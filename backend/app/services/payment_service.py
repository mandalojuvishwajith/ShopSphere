import uuid
from typing import Optional
from sqlalchemy.orm import Session
from ..models.entities import AuditLog, Order, Payment


def execute_simulated_payment(
    db: Session,
    order: Order,
    method: str,
    upi_id: Optional[str] = None,
    card_last4: Optional[str] = None,
    simulate_outcome: str = "auto",
) -> Payment:
    """
    Simulated Indian payment processor.
    Determines Pending / Successful / Failed / Refunded purely on the backend.
    """
    tx_ref = f"TXN-IN-SIM-{uuid.uuid4().hex[:10].upper()}"
    should_fail = simulate_outcome == "fail"

    if method == "UPI" and upi_id and upi_id.strip().lower().endswith("@fail"):
        should_fail = True
    if method in ("DEBIT_CARD", "CREDIT_CARD") and card_last4 == "0000":
        should_fail = True

    if should_fail:
        status_str = "Failed"
        order.status = "Payment Failed"
    elif method == "COD":
        status_str = "Pending"
        order.status = "Confirmed"
    else:
        status_str = "Successful"
        order.status = "Confirmed"

    payment = Payment(
        order_id=order.id,
        method=method,
        status=status_str,
        amount_inr=order.total_inr,
        transaction_ref=tx_ref,
        is_simulated=True,
        metadata_json={
            "simulated": True,
            "disclaimer": "Demonstration simulated Indian payment only — no real gateway charge.",
            "upiId": upi_id,
            "cardLast4": card_last4,
        },
    )
    db.add(payment)
    db.add(
        AuditLog(
            actor=f"user:{order.user_id}",
            action="SIMULATED_PAYMENT",
            target=order.order_number,
            detail=f"Method={method}, Status={status_str}, Amount=INR {order.total_inr}, Ref={tx_ref}",
        )
    )
    return payment
