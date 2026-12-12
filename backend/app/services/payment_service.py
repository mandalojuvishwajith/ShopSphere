import re
import uuid
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from ..models.entities import AuditLog, Order, Payment

UPI_ID_RE = re.compile(r"^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$")


def validate_submitted_payment_details(
    method: str,
    upi_id: Optional[str],
    card_last4: Optional[str],
) -> None:
    """Validate required payment input fields before creating or settling an order."""
    if method == "COD":
        return

    if method in ("DEBIT_CARD", "CREDIT_CARD"):
        last4 = (card_last4 or "").strip()
        if len(last4) != 4 or not last4.isdigit():
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Enter a valid 4-digit card suffix for simulated card payment.",
            )
        return

    if method == "UPI":
        upi = (upi_id or "").strip()
        if not UPI_ID_RE.match(upi):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Enter a valid UPI ID (e.g. name@oksbi).",
            )
        return

    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail=f"Unsupported payment method '{method}'.",
    )


def _validate_payment_credentials(
    method: str,
    upi_id: Optional[str],
    card_last4: Optional[str],
) -> tuple[bool, str]:
    if method == "COD":
        return True, "Cash on Delivery verified."

    if method in ("DEBIT_CARD", "CREDIT_CARD"):
        last4 = (card_last4 or "").strip()
        if len(last4) != 4 or not last4.isdigit():
            return False, "Malformed card digits submitted at checkout."
        if last4 == "0000":
            return (
                False,
                "Simulated card ending in 0000 declined by payment risk filter.",
            )
        return True, f"Card ending in {last4} verified."

    if method == "UPI":
        upi = (upi_id or "").strip().lower()
        if not UPI_ID_RE.match(upi):
            return False, f"Malformed UPI handle '{upi}' blocked by payment gateway guard."
        if upi.endswith("@fail"):
            return (
                False,
                f"Simulated UPI handle '{upi}' declined by payment gateway guard.",
            )
        return True, f"UPI handle '{upi}' verified."

    return False, f"Unsupported payment method '{method}'."


def execute_simulated_payment(
    db: Session,
    order: Order,
    method: str,
    upi_id: Optional[str] = None,
    card_last4: Optional[str] = None,
    simulate_outcome: str = "auto",
) -> Payment:
    """
    Simulated Indian payment processor with server-side credential verification.
    Determines Pending / Successful / Failed purely on the backend and logs AuditLog.
    """
    tx_ref = f"TXN-IN-SIM-{uuid.uuid4().hex[:10].upper()}"
    is_valid, validation_reason = _validate_payment_credentials(
        method=method,
        upi_id=upi_id,
        card_last4=card_last4,
    )
    should_fail = (simulate_outcome == "fail") or (not is_valid)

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
            "note": "Demonstration simulated Indian payment only — no real gateway charge.",
            "validationReason": validation_reason,
            "upiId": upi_id,
            "cardLast4": card_last4,
        },
    )

    db.add(payment)
    db.add(
        AuditLog(
            actor=f"user:{order.user_id}",
            action="PAYMENT_FRAUD_BLOCKED" if should_fail else "SIMULATED_PAYMENT",
            target=order.order_number,
            detail=(
                f"Method={method}, Status={status_str}, Reason={validation_reason}, "
                f"Amount=INR {order.total_inr}, Ref={tx_ref}"
            ),
        )
    )

    return payment