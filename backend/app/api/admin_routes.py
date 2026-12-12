from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from ..automation.n8n_client import (
    WORKFLOW_DEFINITIONS,
    check_n8n_health,
    trigger_n8n_workflow,
)
from ..database import get_db
from ..models.entities import (
    AuditLog,
    AutomationExecution,
    Category,
    Inventory,
    NotificationLog,
    Order,
    OrderItem,
    Payment,
    Product,
    User,
)
from ..schemas.schemas import (
    OrderStatusUpdateRequest,
    ProductCreateRequest,
    ProductUpdateRequest,
    StockAdjustRequest,
    UserManageRequest,
    WorkflowTriggerRequest,
)
from ..security.auth import require_admin
from ..utils.serializers import (
    serialize_execution,
    serialize_order,
    serialize_product,
    serialize_user,
)


router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/analytics")
def get_admin_analytics(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    orders = db.query(Order).options(joinedload(Order.payments)).order_by(Order.created_at.asc()).all()
    payments = db.query(Payment).all()
    products = (
        db.query(Product)
        .options(joinedload(Product.inventory), joinedload(Product.category_rel))
        .filter(Product.is_active == True)  # noqa: E712
        .all()
    )
    customers_count = db.query(User).filter(User.role == "customer").count()

    paid_orders = [o for o in orders if o.status != "Payment Failed" and o.status != "Cancelled"]
    total_revenue = sum(o.total_inr for o in paid_orders)
    failed_payments = sum(1 for p in payments if p.status == "Failed")

    # Group real orders by month/day label
    series_map = defaultdict(lambda: {"revenue": 0, "orders": 0})
    for o in paid_orders:
        label = o.created_at.strftime("%d %b") if o.created_at else "Recent"
        series_map[label]["revenue"] += o.total_inr
        series_map[label]["orders"] += 1

    revenue_series = [
        {"label": k, "revenue": v["revenue"], "orders": v["orders"]}
        for k, v in series_map.items()
    ]

    cat_map = defaultdict(int)
    total_units = 0
    low_stock = 0
    for p in products:
        qty = p.inventory.quantity if p.inventory else 0
        thresh = p.inventory.low_stock_threshold if p.inventory else 20
        total_units += qty
        if qty <= thresh:
            low_stock += 1
        slug = p.category_rel.slug if p.category_rel else "Other"
        cat_map[slug] += qty

    category_stock = [
        {
            "category": cat,
            "units": units,
            "pct": round((units / (total_units or 1)) * 100),
        }
        for cat, units in cat_map.items()
    ]

    audits = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(12).all()

    return {
        "totalRevenue": total_revenue,
        "totalOrders": len(orders),
        "paidOrders": len(paid_orders),
        "failedPayments": failed_payments,
        "totalCustomers": customers_count,
        "lowStockProducts": low_stock,
        "totalUnitsInStock": total_units,
        "revenueSeries": revenue_series,
        "categoryStock": category_stock,
        "recentAuditLogs": [
            {
                "id": a.id,
                "actor": a.actor,
                "action": a.action,
                "target": a.target,
                "detail": a.detail,
                "createdAt": a.created_at.isoformat() if a.created_at else "",
            }
            for a in audits
        ],
    }


@router.post("/products", status_code=status.HTTP_201_CREATED)
def create_product(
    payload: ProductCreateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    category = db.query(Category).filter(Category.slug.ilike(payload.category.strip())).first()
    if not category:
        raise HTTPException(status_code=404, detail=f"Category '{payload.category}' not found.")

    if db.query(Product).filter(Product.slug == payload.slug).first():
        raise HTTPException(status_code=409, detail="Product slug already exists.")
    if db.query(Product).filter(Product.sku == payload.sku).first():
        raise HTTPException(status_code=409, detail="Product SKU already exists.")

    prod = Product(
        id=f"prod-{payload.slug}",
        slug=payload.slug,
        name=payload.name,
        tagline=payload.tagline,
        category_id=category.id,
        price=payload.price,
        compare_at_price=payload.compareAtPrice,
        badge=payload.badge,
        sku=payload.sku,
        hero_image=payload.heroImage,
        description=payload.description,
        finishes_json=[{"id": "glacier-silver", "name": "Glacier Silver", "hex": "#D6EAF5", "metalness": 0.9, "roughness": 0.18}],
        highlights_json=["Precision CNC Chassis", "2-Year SphereCare+ India Warranty"],
        specs_json=[{"label": "Origin", "value": "ShopSphere Studio"}],
    )
    db.add(prod)
    db.flush()
    db.add(Inventory(product_id=prod.id, quantity=payload.stock, low_stock_threshold=20))
    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_PRODUCT_CREATED",
            target=prod.sku,
            detail=f"Created {prod.name} at INR {prod.price} with stock {payload.stock}",
        )
    )
    db.commit()
    reloaded = (
        db.query(Product)
        .options(joinedload(Product.category_rel), joinedload(Product.inventory), joinedload(Product.reviews))
        .filter(Product.id == prod.id)
        .first()
    )
    return {"product": serialize_product(reloaded)}


@router.patch("/products/{product_id}")
def update_product(
    product_id: str,
    payload: ProductUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prod = (
        db.query(Product)
        .options(joinedload(Product.category_rel), joinedload(Product.inventory), joinedload(Product.reviews))
        .filter(Product.id == product_id, Product.is_active == True)  # noqa: E712
        .first()
    )
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found.")

    if payload.category is not None:
        cat = db.query(Category).filter(Category.slug.ilike(payload.category.strip())).first()
        if not cat:
            raise HTTPException(status_code=404, detail=f"Category '{payload.category}' not found.")
        prod.category_id = cat.id

    if payload.name is not None:
        prod.name = payload.name.strip()
    if payload.tagline is not None:
        prod.tagline = payload.tagline.strip()
    if payload.price is not None:
        prod.price = payload.price
    if "compareAtPrice" in payload.model_fields_set:
        prod.compare_at_price = payload.compareAtPrice
    if payload.badge is not None:
        prod.badge = payload.badge.strip() or None
    if payload.heroImage is not None:
        prod.hero_image = payload.heroImage.strip()
    if payload.description is not None:
        prod.description = payload.description.strip()
    if payload.stock is not None and prod.inventory:
        prod.inventory.quantity = payload.stock

    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_PRODUCT_UPDATED",
            target=prod.sku,
            detail=f"Updated product {prod.name} (INR {prod.price})",
        )
    )
    db.commit()
    db.refresh(prod)
    return {"product": serialize_product(prod)}


@router.delete("/products/{product_id}")
def delete_product(
    product_id: str,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prod = db.query(Product).filter(Product.id == product_id, Product.is_active == True).first()  # noqa: E712
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found.")

    has_orders = db.query(OrderItem.id).filter(OrderItem.product_id == product_id).first() is not None
    if has_orders:
        # Preserve historical order foreign key integrity via soft-archive
        prod.is_active = False
        mode = "archived"
    else:
        db.delete(prod)
        mode = "deleted"

    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_PRODUCT_REMOVED",
            target=product_id,
            detail=f"Product {prod.name} ({mode})",
        )
    )
    db.commit()
    return {"message": f"Product {mode} successfully.", "productId": product_id, "mode": mode}


@router.patch("/inventory/{product_id}")
def adjust_inventory(
    product_id: str,
    payload: StockAdjustRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inv = db.query(Inventory).filter(Inventory.product_id == product_id).first()
    if not inv:
        raise HTTPException(status_code=404, detail="Inventory record not found.")

    next_qty = inv.quantity + payload.delta
    if next_qty < 0:
        raise HTTPException(status_code=409, detail="Inventory quantity cannot drop below zero.")

    inv.quantity = next_qty
    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_STOCK_ADJUSTED",
            target=product_id,
            detail=f"Adjusted stock by {payload.delta:+d} -> {next_qty} units",
        )
    )
    db.commit()

    prod = (
        db.query(Product)
        .options(joinedload(Product.category_rel), joinedload(Product.inventory), joinedload(Product.reviews))
        .filter(Product.id == product_id)
        .first()
    )
    return {"product": serialize_product(prod)}


@router.get("/orders")
def list_all_orders(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    orders = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments))
        .order_by(Order.created_at.desc())
        .all()
    )
    return {"orders": [serialize_order(o) for o in orders]}


@router.patch("/orders/{order_number}/status")
def update_order_status(
    order_number: str,
    payload: OrderStatusUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments), joinedload(Order.user))
        .filter(Order.order_number == order_number.strip())
        .first()
    )
    if not order:
        raise HTTPException(status_code=404, detail="Order not found.")

    order.status = payload.status
    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_ORDER_STATUS_UPDATED",
            target=order.order_number,
            detail=f"Order status changed to {payload.status}",
        )
    )
    db.commit()
    db.refresh(order)

    wf4 = trigger_n8n_workflow(
        db,
        "customer_notifications",
        {
            "orderNumber": order.order_number,
            "recipient": order.user.email if order.user else order.shipping_mobile,
            "status": order.status,
        },
        source="admin_order_update",
        actor=admin_user.email,
    )

    return {"order": serialize_order(order), "automation": serialize_execution(wf4)}


@router.get("/users")
def list_users(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return {"users": [serialize_user(u) for u in users]}


@router.patch("/users/{user_id}")
def manage_user(
    user_id: int,
    payload: UserManageRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin_user.id and payload.isActive is False:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own active account.")

    if payload.isActive is not None:
        target.is_active = payload.isActive
    if payload.tier is not None:
        target.tier = payload.tier.strip()

    db.add(
        AuditLog(
            actor=admin_user.email,
            action="ADMIN_USER_UPDATED",
            target=target.email,
            detail=f"Updated user status active={target.is_active}, tier={target.tier}",
        )
    )
    db.commit()
    db.refresh(target)
    return {"user": serialize_user(target)}


@router.get("/workflows")
def list_workflows(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    n8n_status = check_n8n_health()
    executions = (
        db.query(AutomationExecution)
        .order_by(AutomationExecution.id.desc())
        .limit(40)
        .all()
    )
    notif_logs = db.query(NotificationLog).order_by(NotificationLog.id.desc()).limit(10).all()

    return {
        "n8nHealth": n8n_status,
        "workflows": WORKFLOW_DEFINITIONS,
        "executions": [serialize_execution(e) for e in executions],
        "notificationLogs": [
            {
                "id": n.id,
                "orderNumber": n.order_number,
                "recipient": n.recipient,
                "subject": n.subject,
                "deliveryStatus": n.delivery_status,
                "createdAt": n.created_at.isoformat() if n.created_at else "",
            }
            for n in notif_logs
        ],
    }


@router.post("/workflows/{workflow_key}/execute")
def execute_workflow(
    workflow_key: str,
    payload: WorkflowTriggerRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        execution = trigger_n8n_workflow(
            db=db,
            workflow_key=workflow_key,
            payload={
                "triggeredBy": admin_user.email,
                **payload.payload,
            },
            source="admin_manual_execute",
            actor=admin_user.email,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))

    return {"execution": serialize_execution(execution)}


@router.get("/executions")
def list_executions(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    executions = (
        db.query(AutomationExecution)
        .order_by(AutomationExecution.id.desc())
        .limit(50)
        .all()
    )
    return {"executions": [serialize_execution(e) for e in executions]}
