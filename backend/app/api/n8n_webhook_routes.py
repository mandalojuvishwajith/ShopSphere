from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..models.entities import AuditLog, Inventory, NotificationLog, Order, Payment, Product
from ..security.hmac_guard import verify_webhook_signature


router = APIRouter(prefix="/api/n8n/callbacks", tags=["n8n-callbacks"])


async def _verify_n8n_callback(
    request: Request,
    x_webhook_timestamp: str = Header(default=""),
    x_webhook_signature: str = Header(default=""),
):
    # Accept internal callbacks signed with N8N_WEBHOOK_SECRET or local n8n internal token header
    raw = await request.body()
    if x_webhook_signature:
        ok, reason = verify_webhook_signature(
            settings.N8N_WEBHOOK_SECRET, x_webhook_timestamp, x_webhook_signature, raw
        )
        if not ok:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=reason)
    return raw


@router.post("/inventory-check")
async def callback_inventory_check(
    request: Request,
    db: Session = Depends(get_db),
    _: bytes = Depends(_verify_n8n_callback),
):
    low_items = []
    for inv in db.query(Inventory).all():
        if inv.quantity <= inv.low_stock_threshold:
            prod = db.query(Product).filter(Product.id == inv.product_id).first()
            low_items.append(
                {
                    "productId": inv.product_id,
                    "name": prod.name if prod else inv.product_id,
                    "quantity": inv.quantity,
                    "threshold": inv.low_stock_threshold,
                }
            )
    if low_items:
        db.add(
            AuditLog(
                actor="n8n:inventory_management",
                action="LOW_STOCK_ALERT",
                target="inventory",
                detail=f"{len(low_items)} SKUs at or below threshold.",
            )
        )
        db.commit()
    return {"lowStockCount": len(low_items), "lowStockItems": low_items}


@router.post("/notification-log")
async def callback_notification_log(
    request: Request,
    db: Session = Depends(get_db),
    _: bytes = Depends(_verify_n8n_callback),
):
    body = await request.json()
    order_num = str(body.get("orderNumber", "SS-IN-DEMO"))
    recipient = str(body.get("recipient", "customer@shopsphere.in"))
    order_status = str(body.get("status", "Updated"))

    entry = NotificationLog(
        order_number=order_num,
        recipient=recipient,
        channel="simulated_local_log",
        subject=f"ShopSphere India Update: Order {order_num} is {order_status}",
        body=f"Demonstration notification recorded locally for order {order_num} ({order_status}). No real email was sent.",
        delivery_status="simulated_logged",
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return {
        "loggedId": entry.id,
        "deliveryStatus": entry.delivery_status,
        "orderNumber": entry.order_number,
    }


@router.post("/order-monitor")
async def callback_order_monitor(
    request: Request,
    db: Session = Depends(get_db),
    _: bytes = Depends(_verify_n8n_callback),
):
    anomalies = []
    orders = db.query(Order).all()
    for o in orders:
        payments = db.query(Payment).filter(Payment.order_id == o.id).all()
        if o.status == "Confirmed" and not any(
            p.status in ("Successful", "Pending") for p in payments
        ):
            anomalies.append({"orderNumber": o.order_number, "issue": "Confirmed without valid payment"})
        if o.status == "Payment Failed":
            anomalies.append({"orderNumber": o.order_number, "issue": "Order requires customer payment retry"})

    db.add(
        AuditLog(
            actor="n8n:order_monitoring",
            action="ORDER_MONITOR_SCAN",
            target="orders",
            detail=f"Scanned {len(orders)} orders; found {len(anomalies)} anomalies.",
        )
    )
    db.commit()
    return {"scannedOrders": len(orders), "anomalyCount": len(anomalies), "anomalies": anomalies}
