from collections import defaultdict
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from ..automation.n8n_client import trigger_n8n_workflow
from ..database import get_db
from ..models.entities import Cart, CartItem, Inventory, Order, Payment, User
from ..schemas.schemas import PaymentProcessRequest, PlaceOrderRequest
from ..security.auth import get_current_user
from ..services.order_service import create_order_atomic
from ..services.payment_service import execute_simulated_payment, validate_submitted_payment_details
from ..utils.serializers import serialize_execution, serialize_order


router = APIRouter(prefix="/api/orders", tags=["orders"])


@router.get("")
def list_my_orders(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    orders = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments))
        .filter(Order.user_id == current_user.id)
        .order_by(Order.created_at.desc())
        .all()
    )
    return {"orders": [serialize_order(o) for o in orders]}


@router.get("/{order_number}")
def get_order_tracking(
    order_number: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments))
        .filter(Order.order_number == order_number.strip())
    )
    if current_user.role != "admin":
        query = query.filter(Order.user_id == current_user.id)
    order = query.first()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return {"order": serialize_order(order)}


@router.post("", status_code=status.HTTP_201_CREATED)
def place_order(
    payload: PlaceOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order, payment = create_order_atomic(db=db, user=current_user, req=payload)

    # Trigger genuine n8n workflows (records real execution result; never fabricates)
    wf1 = trigger_n8n_workflow(
        db,
        "order_processing",
        {
            "orderNumber": order.order_number,
            "customerEmail": current_user.email,
            "totalInr": order.total_inr,
            "paymentMethod": payment.method,
            "paymentStatus": payment.status,
        },
        source="checkout",
        actor=current_user.email,
    )
    wf2 = trigger_n8n_workflow(
        db,
        "payment_processing",
        {
            "orderNumber": order.order_number,
            "transactionRef": payment.transaction_ref,
            "amountInr": payment.amount_inr,
            "method": payment.method,
            "status": payment.status,
        },
        source="checkout",
        actor=current_user.email,
    )

    executions = [serialize_execution(wf1), serialize_execution(wf2)]
    if payment.status in ("Successful", "Pending"):
        wf3 = trigger_n8n_workflow(
            db,
            "inventory_management",
            {
                "orderNumber": order.order_number,
                "items": [
                    {"productId": i.product_id, "quantity": i.quantity}
                    for i in order.items
                ],
            },
            source="checkout",
            actor=current_user.email,
        )
        wf4 = trigger_n8n_workflow(
            db,
            "customer_notifications",
            {
                "orderNumber": order.order_number,
                "recipient": current_user.email,
                "status": order.status,
            },
            source="checkout",
            actor=current_user.email,
        )
        executions.extend([serialize_execution(wf3), serialize_execution(wf4)])

    order_reloaded = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments))
        .filter(Order.id == order.id)
        .first()
    )
    return {
        "order": serialize_order(order_reloaded),
        "payment": {
            "method": payment.method,
            "status": payment.status,
            "transactionRef": payment.transaction_ref,
            "amountInr": payment.amount_inr,
            "isSimulated": payment.is_simulated,
        },
        "automations": executions,
    }


@router.post("/{order_number}/pay")
def retry_simulated_payment(
    order_number: str,
    payload: PaymentProcessRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = (
        db.query(Order)
        .options(joinedload(Order.items), joinedload(Order.payments))
        .filter(Order.order_number == order_number.strip(), Order.user_id == current_user.id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    already_paid = any(p.status == "Successful" for p in order.payments)
    if already_paid:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Payment has already been settled for this order.",
        )

    validate_submitted_payment_details(
        method=payload.paymentMethod,
        upi_id=payload.upiId,
        card_last4=payload.cardLast4,
    )

    had_settled_or_cod = any(p.status in ("Successful", "Pending") for p in order.payments)
    inventory_to_deduct: list[tuple[Inventory, int]] = []
    if not had_settled_or_cod:
        qty_by_product: dict[str, int] = defaultdict(int)
        for item in order.items:
            qty_by_product[item.product_id] += item.quantity
        for product_id in sorted(qty_by_product):
            requested = qty_by_product[product_id]
            inv = (
                db.query(Inventory)
                .filter(Inventory.product_id == product_id)
                .with_for_update()
                .first()
            )
            available = inv.quantity if inv else 0
            if available < requested:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Insufficient stock to retry payment for {product_id}: requested {requested}, available {available}.",
                )
            if inv is not None:
                inventory_to_deduct.append((inv, requested))

    try:
        payment = execute_simulated_payment(
            db=db,
            order=order,
            method=payload.paymentMethod,
            upi_id=payload.upiId,
            card_last4=payload.cardLast4,
            simulate_outcome=payload.simulateOutcome or "auto",
        )
        if not had_settled_or_cod and payment.status in ("Successful", "Pending"):
            for inv, requested in inventory_to_deduct:
                inv.quantity -= requested
            user_cart = db.query(Cart).filter(Cart.user_id == current_user.id).first()
            if user_cart:
                db.query(CartItem).filter(CartItem.cart_id == user_cart.id).delete()
        db.commit()
    except Exception:
        db.rollback()
        raise

    db.refresh(order)
    db.refresh(payment)

    wf2 = trigger_n8n_workflow(
        db,
        "payment_processing",
        {
            "orderNumber": order.order_number,
            "transactionRef": payment.transaction_ref,
            "amountInr": payment.amount_inr,
            "method": payment.method,
            "status": payment.status,
        },
        source="payment_retry",
        actor=current_user.email,
    )

    return {
        "order": serialize_order(order),
        "payment": {
            "method": payment.method,
            "status": payment.status,
            "transactionRef": payment.transaction_ref,
            "amountInr": payment.amount_inr,
            "isSimulated": True,
        },
        "automation": serialize_execution(wf2),
    }
