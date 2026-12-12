import json
import time

from app.config import settings
from app.security.hmac_guard import compute_webhook_signature
from conftest import auth_headers


def _signed_callback(client, path, payload):
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    timestamp = str(int(time.time()))
    signature = compute_webhook_signature(settings.N8N_WEBHOOK_SECRET, timestamp, body)
    return client.post(
        path,
        content=body,
        headers={
            "Content-Type": "application/json",
            "X-Webhook-Timestamp": timestamp,
            "X-Webhook-Signature": f"sha256={signature}",
        },
    )


def test_n8n_callbacks_and_honest_execution_recording(client):
    login = client.post(
        "/api/auth/login",
        json={"email": "admin@shopsphere.in", "password": "SphereAdmin#2026"},
    )
    token = login.json()["accessToken"]

    # Test callback endpoints invoked by n8n workflows
    unauthenticated = client.post("/api/n8n/callbacks/inventory-check", json={})
    assert unauthenticated.status_code == 401

    inv_cb = _signed_callback(client, "/api/n8n/callbacks/inventory-check", {})
    assert inv_cb.status_code == 200
    assert "lowStockCount" in inv_cb.json()

    notif_cb = _signed_callback(
        client,
        "/api/n8n/callbacks/notification-log",
        {"orderNumber": "SS-IN-2026-8841", "recipient": "aarav.sharma@shopsphere.in", "status": "In Transit"},
    )
    assert notif_cb.status_code == 200
    assert notif_cb.json()["deliveryStatus"] == "simulated_logged"

    mon_cb = _signed_callback(client, "/api/n8n/callbacks/order-monitor", {})
    assert mon_cb.status_code == 200
    assert mon_cb.json()["scannedOrders"] >= 2

    # Triggering workflow records honest status ('success' if n8n up, 'failed' with error if n8n offline)
    exec_res = client.post(
        "/api/admin/workflows/order_monitoring/execute",
        headers=auth_headers(token),
        json={"payload": {"source": "pytest"}},
    )
    assert exec_res.status_code == 200
    ex = exec_res.json()["execution"]
    assert ex["workflowKey"] == "order_monitoring"
    assert ex["status"] in ("success", "failed")
    if ex["status"] == "failed":
        assert ex["n8nExecutionId"] is None
        assert ex["errorMessage"]
    else:
        assert ex["n8nExecutionId"]
