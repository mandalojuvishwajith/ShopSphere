import os
import subprocess
import sys
import time
import uuid
from pathlib import Path
import httpx


ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
N8N_BIN_JS = ROOT / "n8n_local" / "node_modules" / "n8n" / "bin" / "n8n"
N8N_USER_FOLDER = ROOT / "n8n_local" / ".n8n_data"


def wait_for_http(url: str, timeout_s: int = 45) -> None:
    deadline = time.time() + timeout_s
    last_err = None
    while time.time() < deadline:
        try:
            r = httpx.get(url, timeout=2.0)
            if r.status_code < 500:
                return
        except Exception as exc:
            last_err = exc
        time.sleep(1.0)
    raise RuntimeError(f"Timed out waiting for {url}: {last_err}")


def kill_proc_tree(proc: subprocess.Popen) -> None:
    if proc.poll() is not None:
        return
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        proc.terminate()


def main() -> int:
    env_n8n = os.environ.copy()
    env_n8n.update(
        {
            "N8N_USER_FOLDER": str(N8N_USER_FOLDER),
            "N8N_HOST": "127.0.0.1",
            "N8N_PORT": "5678",
            "N8N_PROTOCOL": "http",
            "WEBHOOK_URL": "http://127.0.0.1:5678/",
            "N8N_DIAGNOSTICS_ENABLED": "false",
            "N8N_PERSONALIZATION_ENABLED": "false",
            "N8N_USE_WORKFLOW_PUBLICATION_SERVICE": "false",
        }
    )

    n8n_log_path = ROOT / "n8n_local" / "n8n_live.log"
    n8n_log_f = open(n8n_log_path, "w", encoding="utf-8")
    n8n_proc = subprocess.Popen(
        ["node", str(N8N_BIN_JS), "start"],
        cwd=str(ROOT),
        env=env_n8n,
        stdout=n8n_log_f,
        stderr=subprocess.STDOUT,
    )
    api_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"],
        cwd=str(BACKEND_DIR),
        env=os.environ.copy(),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    try:
        print("Waiting for n8n (127.0.0.1:5678) and FastAPI (127.0.0.1:8000)...")
        wait_for_http("http://127.0.0.1:5678/healthz", timeout_s=50)
        wait_for_http("http://127.0.0.1:8000/api/health", timeout_s=30)
        time.sleep(3)
        print("Both services online! Executing 12-step live integration test...")

        client = httpx.Client(base_url="http://127.0.0.1:8000", timeout=15.0)

        # 1. Register a fresh customer
        email = f"live.cust.{uuid.uuid4().hex[:6]}@shopsphere.in"
        reg = client.post(
            "/api/auth/register",
            json={
                "name": "Kavya Iyer",
                "email": email,
                "phone": "+919845671234",
                "password": "KavyaPass#2026",
            },
        )
        assert reg.status_code == 201, reg.text
        print("1. Registered customer:", email)

        # 2. Log in
        login = client.post("/api/auth/login", json={"email": email, "password": "KavyaPass#2026"})
        assert login.status_code == 200, login.text
        cust_headers = {"Authorization": f"Bearer {login.json()['accessToken']}"}
        print("2. Customer logged in with JWT.")

        # 3. Browse products
        prods = client.get("/api/products").json()["products"]
        target = next(p for p in prods if p["slug"] == "sphere-chrono-titanium")
        stock_before = target["stock"]
        print(f"3. Browsed {len(prods)} INR products. Target={target['name']} (stock={stock_before}).")

        # 4. Add product to Bag
        bag_add = client.post(
            "/api/bag/items",
            headers=cust_headers,
            json={"productId": target["id"], "finishId": "brushed-titanium", "capacity": "45 mm", "quantity": 1},
        )
        assert bag_add.status_code == 201, bag_add.text
        print("4. Added item to backend Bag.")

        # 5 & 6. Place order & complete simulated UPI payment (triggers n8n WF1-4)
        order_res = client.post(
            "/api/orders",
            headers=cust_headers,
            json={
                "address": {
                    "customerName": "Kavya Iyer",
                    "mobile": "+919845671234",
                    "houseFlat": "12B, Marina Residency",
                    "street": "Cathedral Road",
                    "area": "Gopalapuram",
                    "city": "Chennai",
                    "state": "Tamil Nadu",
                    "pinCode": "600086",
                    "country": "India",
                },
                "shippingTier": "express",
                "paymentMethod": "UPI",
                "upiId": "kavya@okaxis",
                "simulateOutcome": "auto",
                "idempotencyKey": f"live-e2e-{uuid.uuid4().hex[:8]}",
            },
        )
        assert order_res.status_code == 201, order_res.text
        order_data = order_res.json()
        assert order_data["payment"]["status"] == "Successful"
        order_num = order_data["order"]["orderNumber"]
        print(f"5-6. Order {order_num} placed & simulated payment Successful (total=₹{order_data['order']['total']:,}).")

        # 7. Verify inventory deduction
        target_after = client.get("/api/products/sphere-chrono-titanium").json()["product"]
        assert target_after["stock"] == stock_before - 1
        print(f"7. Inventory deducted cleanly: {stock_before} -> {target_after['stock']}.")

        # 8. Verify order persistence
        hist = client.get("/api/orders", headers=cust_headers)
        assert hist.status_code == 200
        assert any(o["orderNumber"] == order_num for o in hist.json()["orders"])
        print("8. Order persisted in SQLite purchase history.")

        # 9 & 10. Admin login + trigger ALL 6 actual n8n workflows + verify real execution IDs
        adm_login = client.post(
            "/api/auth/login",
            json={"email": "admin@shopsphere.in", "password": "SphereAdmin#2026"},
        )
        assert adm_login.status_code == 200
        adm_headers = {"Authorization": f"Bearer {adm_login.json()['accessToken']}"}

        wf_keys = [
            "order_processing",
            "payment_processing",
            "inventory_management",
            "customer_notifications",
            "ai_customer_support",
            "order_monitoring",
        ]
        for key in wf_keys:
            r = client.post(
                f"/api/admin/workflows/{key}/execute",
                headers=adm_headers,
                json={"payload": {"orderNumber": order_num, "recipient": email, "status": "Confirmed"}},
            )
            assert r.status_code == 200, r.text
            ex = r.json()["execution"]
            assert ex["status"] == "success", f"Workflow {key} failed: {ex}"
            assert ex["n8nExecutionId"], f"Missing real executionId for {key}"
            print(f"   [n8n LIVE] {key} -> status={ex['status']}, executionId={ex['n8nExecutionId']} ({ex['durationMs']}ms)")

        print("9-10. All 6 n8n workflows executed live with real execution IDs!")

        # 11 & 12. Run all 3 AutoShield security scenarios (vulnerable vs secured)
        for sc in ("webhook_spoofing", "replay_attack", "prompt_injection"):
            v = client.post(
                "/api/security-lab/run",
                headers=adm_headers,
                json={"scenarioKey": sc, "mode": "vulnerable"},
            ).json()["result"]
            s = client.post(
                "/api/security-lab/run",
                headers=adm_headers,
                json={"scenarioKey": sc, "mode": "secured"},
            ).json()["result"]
            assert v["blocked"] is False, f"Expected vulnerable {sc} unblocked"
            assert s["blocked"] is True, f"Expected secured {sc} blocked"
            print(f"   [AutoShield] {sc}: vulnerable HTTP {v['httpStatus']} (blocked={v['blocked']}) -> secured HTTP {s['httpStatus']} (blocked={s['blocked']})")

        print("11-12. All 3 AutoShield security scenarios verified!")
        print("LIVE E2E INTEGRATION PASSED!")
        return 0
    finally:
        for proc in (api_proc, n8n_proc):
            kill_proc_tree(proc)
        n8n_log_f.close()


if __name__ == "__main__":
    raise SystemExit(main())
