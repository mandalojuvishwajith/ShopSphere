import os
import sys
from pathlib import Path
import tempfile
import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

TEST_TEMP_DIR = tempfile.TemporaryDirectory(prefix="shopsphere-tests-")
TEST_DB_PATH = Path(TEST_TEMP_DIR.name) / "shopsphere.db"

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["ENABLE_SECURITY_LAB"] = "true"
os.environ["ENVIRONMENT"] = "test"
os.environ["SEED_DATABASE"] = "true"
os.environ["JWT_SECRET_KEY"] = "test-only-jwt-secret-not-for-deployment"
os.environ["N8N_WEBHOOK_SECRET"] = "test-only-n8n-webhook-secret-not-for-deployment"
os.environ["LAB_SECURED_HMAC_SECRET"] = "test-only-lab-secret-not-for-deployment"
os.environ["ADMIN_EMAIL"] = "admin@shopsphere.in"
os.environ["ADMIN_PASSWORD"] = "SphereAdmin#2026"
os.environ["DEMO_CUSTOMER_EMAIL"] = "aarav.sharma@shopsphere.in"
os.environ["DEMO_CUSTOMER_PASSWORD"] = "SphereCust#2026"

from app.main import app  # noqa: E402
from app.database import engine  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c
    engine.dispose()
    TEST_TEMP_DIR.cleanup()


def auth_headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}
