from datetime import datetime, timedelta, timezone
import jwt
from app.config import settings
from conftest import auth_headers


def test_registration_validation_duplicate_email_and_role_protection(client):
    oversized_password = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Menon",
            "email": "priya.longpassword@example.in",
            "phone": "+919811223344",
            "password": "x" * 73,
        },
    )
    assert oversized_password.status_code == 422

    # Mismatched confirmPassword rejected
    mismatch = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Menon",
            "email": "priya.mismatch@example.in",
            "phone": "+919811223344",
            "password": "StrongPassword#1",
            "confirmPassword": "DifferentPassword#2",
        },
    )
    assert mismatch.status_code == 422

    # Valid customer registration ignores/prevents frontend-supplied admin role
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Menon",
            "email": "priya.menon@example.in",
            "phone": "+919811223344",
            "password": "StrongPassword#1",
            "confirmPassword": "StrongPassword#1",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["role"] == "customer"
    assert body["accessToken"]

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Duplicate",
            "email": "priya.menon@example.in",
            "phone": "+919811223345",
            "password": "StrongPassword#1",
            "confirmPassword": "StrongPassword#1",
        },
    )
    assert dup.status_code == 409


def test_login_incorrect_password_logout_and_token_revocation(client):
    # Incorrect password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "priya.menon@example.in", "password": "WrongPassword#99"},
    )
    assert bad_login.status_code == 401

    # Valid customer login
    login_res = client.post(
        "/api/auth/login",
        json={"email": "priya.menon@example.in", "password": "StrongPassword#1"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["accessToken"]

    me_res = client.get("/api/auth/me", headers=auth_headers(token))
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "priya.menon@example.in"

    # Customer cannot access admin login, admin endpoints, or change role
    assert client.post(
        "/api/auth/admin/login",
        json={"email": "priya.menon@example.in", "password": "StrongPassword#1"},
    ).status_code == 403
    assert client.get("/api/admin/analytics", headers=auth_headers(token)).status_code == 403
    client.patch(
        "/api/auth/profile",
        headers=auth_headers(token),
        json={"name": "Priya Menon", "role": "admin"},
    )
    assert client.get("/api/auth/me", headers=auth_headers(token)).json()["user"]["role"] == "customer"

    # Unauthenticated API requests rejected
    assert client.get("/api/bag").status_code == 401
    assert client.get("/api/admin/analytics").status_code == 401

    # Customer logout invalidates customer token server-side
    logout_res = client.post("/api/auth/logout", headers=auth_headers(token))
    assert logout_res.status_code == 200
    assert client.get("/api/auth/me", headers=auth_headers(token)).status_code == 401


def test_admin_login_independent_sessions_admin_logout_and_expiry(client):
    # Start a customer session simultaneously
    cust_login = client.post(
        "/api/auth/login",
        json={"email": "aarav.sharma@shopsphere.in", "password": "SphereCust#2026"},
    )
    assert cust_login.status_code == 200
    cust_token = cust_login.json()["accessToken"]

    # Admin login via dedicated admin portal endpoint
    adm_login = client.post(
        "/api/auth/admin/login",
        json={"email": "admin@shopsphere.in", "password": "SphereAdmin#2026"},
    )
    assert adm_login.status_code == 200
    assert adm_login.json()["user"]["role"] == "admin"
    adm_token = adm_login.json()["accessToken"]

    # Admin accesses analytics and orders
    assert client.get("/api/admin/analytics", headers=auth_headers(adm_token)).status_code == 200
    assert client.get("/api/admin/orders", headers=auth_headers(adm_token)).status_code == 200

    # Customer cannot view another customer's order
    other_order = client.get("/api/orders/SS-IN-2026-8841", headers=auth_headers(cust_token))
    assert other_order.status_code == 200  # Aarav owns 8841
    priya_token = client.post(
        "/api/auth/login",
        json={"email": "priya.menon@example.in", "password": "StrongPassword#1"},
    ).json()["accessToken"]
    assert client.get("/api/orders/SS-IN-2026-8841", headers=auth_headers(priya_token)).status_code == 404

    # Admin updates order status
    upd = client.patch(
        "/api/admin/orders/SS-IN-2026-8841/status",
        headers=auth_headers(adm_token),
        json={"status": "Delivered"},
    )
    assert upd.status_code == 200
    assert upd.json()["order"]["status"] == "Delivered"

    # Admin logs out -> admin token revoked, customer token STILL valid!
    adm_logout = client.post("/api/auth/logout", headers=auth_headers(adm_token))
    assert adm_logout.status_code == 200
    assert client.get("/api/admin/analytics", headers=auth_headers(adm_token)).status_code == 401
    assert client.get("/api/auth/me", headers=auth_headers(cust_token)).status_code == 200

    # Expired token rejected (requires reauthentication)
    expired_payload = {
        "sub": "1",
        "jti": "expired-test-jti",
        "email": "aarav.sharma@shopsphere.in",
        "role": "customer",
        "iat": int((datetime.now(timezone.utc) - timedelta(hours=2)).timestamp()),
        "exp": int((datetime.now(timezone.utc) - timedelta(hours=1)).timestamp()),
    }
    expired_token = jwt.encode(
        expired_payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM
    )
    assert client.get("/api/auth/me", headers=auth_headers(expired_token)).status_code == 401


def test_admin_product_crud_and_customer_management(client):
    adm_token = client.post(
        "/api/auth/admin/login",
        json={"email": "admin@shopsphere.in", "password": "SphereAdmin#2026"},
    ).json()["accessToken"]

    # Create product
    create_res = client.post(
        "/api/admin/products",
        headers=auth_headers(adm_token),
        json={
            "name": "Sphere Studio Dock Mini",
            "slug": "sphere-studio-dock-mini",
            "tagline": "Compact anodized Thunderbolt dock",
            "category": "Accessories",
            "price": 9999,
            "sku": "SS-ACC-MINI-901",
            "stock": 15,
            "description": "Precision anodized desktop hub with 100W delivery.",
        },
    )
    assert create_res.status_code == 201
    prod_id = create_res.json()["product"]["id"]

    # Edit product
    edit_res = client.patch(
        f"/api/admin/products/{prod_id}",
        headers=auth_headers(adm_token),
        json={"price": 10999, "stock": 22},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["product"]["price"] == 10999
    assert edit_res.json()["product"]["stock"] == 22

    # Delete product
    del_res = client.delete(f"/api/admin/products/{prod_id}", headers=auth_headers(adm_token))
    assert del_res.status_code == 200
    assert client.get("/api/products/sphere-studio-dock-mini").status_code == 404

    # Customer management: suspend and reactivate Priya
    users = client.get("/api/admin/users", headers=auth_headers(adm_token)).json()["users"]
    priya = next(u for u in users if u["email"] == "priya.menon@example.in")
    susp = client.patch(
        f"/api/admin/users/{priya['id']}",
        headers=auth_headers(adm_token),
        json={"isActive": False},
    )
    assert susp.status_code == 200
    assert susp.json()["user"]["isActive"] is False
    assert (
        client.post(
            "/api/auth/login",
            json={"email": "priya.menon@example.in", "password": "StrongPassword#1"},
        ).status_code
        == 403
    )
    # Reactivate and update customer tier
    react = client.patch(
        f"/api/admin/users/{priya['id']}",
        headers=auth_headers(adm_token),
        json={"isActive": True, "tier": "Sphere Studio Pro"},
    )
    assert react.status_code == 200
    assert react.json()["user"]["isActive"] is True
    assert react.json()["user"]["tier"] == "Sphere Studio Pro"

    # Admin product compareAtPrice set and cleared to null
    p2 = client.post(
        "/api/admin/products",
        headers=auth_headers(adm_token),
        json={
            "name": "Sphere Studio Hub",
            "slug": "sphere-studio-hub",
            "tagline": "Precision desk hub",
            "category": "Accessories",
            "price": 12999,
            "compareAtPrice": 15999,
            "sku": "SS-ACC-HUB-902",
            "stock": 10,
            "heroImage": "/images/sphere-desk.jpg",
            "description": "Precision anodized desktop hub with 100W power delivery.",
        },
    )
    assert p2.status_code == 201
    p2_id = p2.json()["product"]["id"]
    assert p2.json()["product"]["compareAtPrice"] == 15999
    cleared = client.patch(
        f"/api/admin/products/{p2_id}",
        headers=auth_headers(adm_token),
        json={"compareAtPrice": None},
    )
    assert cleared.status_code == 200
    assert cleared.json()["product"]["compareAtPrice"] is None
    assert client.delete(f"/api/admin/products/{p2_id}", headers=auth_headers(adm_token)).status_code == 200
