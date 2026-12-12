import hashlib
import hmac
import time
import uuid
import httpx
from fastapi import HTTPException, Request
from ..config import settings
from ..utils.logging_config import logger


async def verify_via_autoshield(request: Request, event_type: str):
    gateway_url = settings.AUTOSHIELD_URL.strip().rstrip("/")
    if not gateway_url:
        # AutoShield gateway is optional; ShopSphere's built-in guards still run.
        return None

    raw_body = await request.body()
    ts = request.headers.get("X-AutoShield-Timestamp", str(int(time.time())))
    secret = settings.AUTOSHIELD_WEBHOOK_SECRET.strip()
    signature = request.headers.get("X-AutoShield-Signature", "")
    if not signature and secret:
        signed_payload = f"{ts}.".encode("utf-8") + raw_body
        digest = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
        signature = f"sha256={digest}"

    headers = {
        "Content-Type": "application/json",
        "X-AutoShield-Signature": signature,
        "X-AutoShield-Timestamp": ts,
        "X-ShopSphere-Origin": request.headers.get("X-ShopSphere-Origin", "shopsphere-fastapi"),
        "X-ShopSphere-Event": event_type,
        "X-Request-Id": request.headers.get("X-Request-Id") or f"req_{uuid.uuid4().hex[:12]}",
        "X-Idempotency-Nonce": request.headers.get("X-Idempotency-Nonce") or f"nonce_{uuid.uuid4().hex[:12]}",
    }
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.post(
                f"{gateway_url}/api/gateway/webhook",
                content=raw_body,
                headers=headers,
            )
    except httpx.RequestError as exc:
        logger.warning("AutoShield gateway unreachable (%s); continuing with local guards", type(exc).__name__)
        return None

    if resp.status_code in (403, 409):
        raise HTTPException(status_code=resp.status_code, detail="Blocked by AutoShield AI Gateway")
    return resp.json()