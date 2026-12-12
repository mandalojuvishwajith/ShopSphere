import hmac
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session
from ..config import settings
from ..database import get_db
from ..models.entities import AuditLog, Inventory, NotificationLog, Order, Payment, Product, SecurityTestResult
from ..schemas.schemas import NotificationCallbackRequest
from ..security.hmac_guard import verify_webhook_signature

router = APIRouter(prefix="/api/n8n/callbacks", tags=["n8n-callbacks"])


def _record_webhook_security_event(db: Session, blocked: bool, reason: str, raw: bytes, endpoint: str):
    is_replay = "freshness" in reason.lower() or "timestamp" in reason.lower()
    scenario = "replay_attack" if is_replay else "webhook_spoofing"
    status_label = "BLOCKED" if blocked else "VERIFIED"
    db.add(SecurityTestResult(
        scenario_key=scenario,
        mode="secured",
        attack_detected=blocked,
        blocked=blocked,
        http_status=401 if blocked else 200,
        summary=f"LIVE EXTERNAL WEBHOOK: {status_label} ? {reason}",
        evidence_json={
            "targetEndpoint": endpoint,
            "source": "External Amazon / n8n Webhook",
            "verificationReason": reason,
            "payloadPreview": raw.decode("utf-8", errors="replace")[:300],
        },
    ))
    db.commit()


async def _verify_n8n_callback(
    request: Request,
    db: Session = Depends(get_db),
    x_webhook_timestamp: str = Header(default=""),
    x_webhook_signature: str = Header(default=""),
    x_shopsphere_webhook_secret: str = Header(default=""),
):
    raw = await request.body()
    endpoint = str(request.url.path)
    if not settings.N8N_WEBHOOK_SECRET:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Webhook authentication is not configured.")
    if x_webhook_signature:
        ok, reason = verify_webhook_signature(settings.N8N_WEBHOOK_SECRET, x_webhook_timestamp, x_webhook_signature, raw)
        _record_webhook_security_event(db, not ok, reason, raw, endpoint)
        if not ok:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=reason)
    elif not hmac.compare_digest(settings.N8N_WEBHOOK_SECRET, x_shopsphere_webhook_secret):
        reason = "Invalid or missing webhook secret header."
        _record_webhook_security_event(db, True, reason, raw, endpoint)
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
    payload: NotificationCallbackRequest,
    db: Session = Depends(get_db),
    _: bytes = Depends(_verify_n8n_callback),
):
    order_exists = (
        db.query(Order.id)
        .filter(Order.order_number == payload.orderNumber)
        .first()
        is not None
    )
    if not order_exists:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    entry = NotificationLog(
        order_number=payload.orderNumber,
        recipient=payload.recipient,
        channel="simulated_local_log",
        subject=f"ShopSphere India Update: Order {payload.orderNumber} is {payload.status}",
        body=f"Demonstration notification recorded for order {payload.orderNumber} ({payload.status}). No real email was sent.",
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
