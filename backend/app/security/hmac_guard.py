import hashlib
import hmac
import time
from typing import Tuple


def compute_webhook_signature(secret: str, timestamp: str, raw_body: bytes) -> str:
    signing_input = f"{timestamp}.".encode("utf-8") + raw_body
    return hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).hexdigest()


def verify_webhook_signature(
    secret: str,
    timestamp_header: str,
    signature_header: str,
    raw_body: bytes,
    max_skew_seconds: int = 300,
) -> Tuple[bool, str]:
    if not timestamp_header or not signature_header:
        return False, "Missing X-Webhook-Timestamp or X-Webhook-Signature header."

    try:
        ts = int(timestamp_header)
    except ValueError:
        return False, "Malformed X-Webhook-Timestamp."

    now = int(time.time())
    if abs(now - ts) > max_skew_seconds:
        return False, f"Timestamp outside allowed {max_skew_seconds}s freshness window."

    expected = compute_webhook_signature(secret, timestamp_header, raw_body)
    provided = signature_header.replace("sha256=", "").strip()

    if not hmac.compare_digest(expected, provided):
        return False, "HMAC-SHA256 signature mismatch."

    return True, "Signature and timestamp verified."
