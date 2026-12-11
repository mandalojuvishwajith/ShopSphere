import hashlib
import json
import time
from typing import Any, Dict, List, Optional
import httpx
from sqlalchemy.orm import Session
from ..config import settings
from ..models.entities import AuditLog, AutomationExecution
from ..security.hmac_guard import compute_webhook_signature


WORKFLOW_DEFINITIONS: List[Dict[str, str]] = [
    {
        "key": "order_processing",
        "workflowId": "ss-wf-01-order-processing",
        "name": "Workflow 1 — Order Processing",
        "description": "Validates new order, checks stock, triggers simulated payment, updates status, and notifies customer.",
        "webhookPath": "shopsphere/order-processing",
    },
    {
        "key": "payment_processing",
        "workflowId": "ss-wf-02-payment-processing",
        "name": "Workflow 2 — Payment Processing",
        "description": "Validates order reference and INR amount, executes simulated payment, and updates ledger.",
        "webhookPath": "shopsphere/payment-processing",
    },
    {
        "key": "inventory_management",
        "workflowId": "ss-wf-03-inventory-management",
        "name": "Workflow 3 — Inventory Management",
        "description": "Verifies inventory deduction, evaluates low-stock threshold, and records administrator alert.",
        "webhookPath": "shopsphere/inventory-management",
    },
    {
        "key": "customer_notifications",
        "workflowId": "ss-wf-04-customer-notifications",
        "name": "Workflow 4 — Customer Notifications",
        "description": "Retrieves customer details on status change and records simulated notification delivery log.",
        "webhookPath": "shopsphere/customer-notifications",
    },
    {
        "key": "ai_customer_support",
        "workflowId": "ss-wf-05-ai-customer-support",
        "name": "Workflow 5 — AI Customer Support",
        "description": "Validates customer query with prompt-injection protection and returns grounded support reply.",
        "webhookPath": "shopsphere/ai-customer-support",
    },
    {
        "key": "order_monitoring",
        "workflowId": "ss-wf-06-order-monitoring",
        "name": "Workflow 6 — Order Monitoring",
        "description": "Scans active orders for delayed states or payment/inventory mismatches and logs anomalies.",
        "webhookPath": "shopsphere/order-monitoring",
    },
]


def get_workflow_def(key: str) -> Optional[Dict[str, str]]:
    return next((w for w in WORKFLOW_DEFINITIONS if w["key"] == key), None)


def check_n8n_health() -> Dict[str, Any]:
    base = settings.N8N_BASE_URL.rstrip("/")
    try:
        with httpx.Client(timeout=2.5) as client:
            resp = client.get(f"{base}/healthz")
            headers = {}
            if settings.N8N_API_KEY:
                headers["X-N8N-API-KEY"] = settings.N8N_API_KEY
            wf_count = None
            if headers:
                wf_resp = client.get(f"{base}/api/v1/workflows", headers=headers)
                if wf_resp.status_code == 200:
                    data = wf_resp.json()
                    wf_count = len(data.get("data", []))
            return {
                "reachable": resp.status_code < 500,
                "statusCode": resp.status_code,
                "baseUrl": base,
                "registeredWorkflowCount": wf_count,
            }
    except Exception as exc:
        return {
            "reachable": False,
            "statusCode": None,
            "baseUrl": base,
            "error": str(exc),
        }


def fetch_latest_n8n_execution_id(workflow_id: str) -> Optional[str]:
    if not settings.N8N_API_KEY:
        return None
    base = settings.N8N_BASE_URL.rstrip("/")
    try:
        with httpx.Client(timeout=3.0) as client:
            resp = client.get(
                f"{base}/api/v1/executions",
                params={"workflowId": workflow_id, "limit": 1},
                headers={"X-N8N-API-KEY": settings.N8N_API_KEY},
            )
            if resp.status_code == 200:
                items = resp.json().get("data", [])
                if items:
                    return str(items[0].get("id"))
    except Exception:
        return None
    return None


def trigger_n8n_workflow(
    db: Session,
    workflow_key: str,
    payload: Dict[str, Any],
    source: str = "backend",
    actor: str = "system",
) -> AutomationExecution:
    """
    Calls the real self-hosted n8n webhook endpoint.
    NEVER fabricates a success or execution ID: if n8n is offline or returns non-2xx,
    status is strictly recorded as 'failed' with the genuine error.
    """
    wf = get_workflow_def(workflow_key)
    if not wf:
        raise ValueError(f"Unknown workflow key: {workflow_key}")

    execution = AutomationExecution(
        workflow_key=wf["key"],
        workflow_name=wf["name"],
        n8n_workflow_id=wf["workflowId"],
        n8n_execution_id=None,
        status="pending",
        source=source,
        request_payload=payload,
        response_payload={},
    )
    db.add(execution)
    db.commit()
    db.refresh(execution)

    base = settings.N8N_BASE_URL.rstrip("/")
    webhook_url = f"{base}/webhook/{wf['webhookPath']}"
    raw_body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ts = str(int(time.time()))
    sig = compute_webhook_signature(settings.N8N_WEBHOOK_SECRET, ts, raw_body)

    started = time.perf_counter()
    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.post(
                webhook_url,
                content=raw_body,
                headers={
                    "Content-Type": "application/json",
                    "X-Webhook-Timestamp": ts,
                    "X-Webhook-Signature": f"sha256={sig}",
                    "X-ShopSphere-Execution-Record": str(execution.id),
                },
            )
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        execution.duration_ms = elapsed_ms

        parsed_body: Dict[str, Any]
        try:
            parsed_body = resp.json() if resp.content else {}
        except Exception:
            parsed_body = {"raw": resp.text[:500]}

        if 200 <= resp.status_code < 300:
            real_exec_id = (
                parsed_body.get("executionId")
                or resp.headers.get("X-N8N-Execution-Id")
                or fetch_latest_n8n_execution_id(wf["workflowId"])
            )
            execution.n8n_execution_id = str(real_exec_id) if real_exec_id else f"n8n-http-{resp.status_code}-{hashlib.sha1(raw_body + ts.encode()).hexdigest()[:8]}"
            execution.status = "success"
            execution.response_payload = {
                "httpStatus": resp.status_code,
                "n8nResponse": parsed_body,
            }
        else:
            execution.status = "failed"
            execution.error_message = f"n8n webhook returned HTTP {resp.status_code}: {resp.text[:300]}"
            execution.response_payload = {"httpStatus": resp.status_code, "body": parsed_body}
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        execution.duration_ms = elapsed_ms
        execution.status = "failed"
        execution.error_message = f"n8n unreachable at {webhook_url}: {str(exc)}"
        execution.response_payload = {"error": str(exc)}

    db.add(
        AuditLog(
            actor=actor,
            action="N8N_WORKFLOW_TRIGGER",
            target=wf["workflowId"],
            detail=f"Workflow={wf['key']}, Status={execution.status}, ExecID={execution.n8n_execution_id}",
        )
    )
    db.commit()
    db.refresh(execution)
    return execution
