from conftest import auth_headers


def test_registration_assigns_customer_role_even_if_admin_attempted(client):
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Priya Menon",
            "email": "priya.menon@example.in",
            "phone": "+919811223344",
            "password": "StrongPassword#1",
            "role": "admin",
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["role"] == "customer"
    assert body["accessToken"]


def test_login_logout_and_protected_routes(client):
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "priya.menon@example.in",
            "password": "StrongPassword#1",
        },
    )
    assert login_res.status_code == 200
    token = login_res.json()["accessToken"]

    me_res = client.get("/api/auth/me", headers=auth_headers(token))
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "priya.menon@example.in"

    # Customer cannot access admin analytics
    forbidden_res = client.get("/api/admin/analytics", headers=auth_headers(token))
    assert forbidden_res.status_code == 403

    # Unauthenticated cannot access bag
    unauth_res = client.get("/api/bag")
    assert unauth_res.status_code == 401

    logout_res = client.post("/api/auth/logout", headers=auth_headers(token))
    assert logout_res.status_code == 200


def test_admin_login_and_admin_endpoints(client):
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "admin@shopsphere.in",
            "password": "SphereAdmin#2026",
        },
    )
    assert login_res.status_code == 200
    assert login_res.json()["user"]["role"] == "admin"
    token = login_res.json()["accessToken"]

    ana_res = client.get("/api/admin/analytics", headers=auth_headers(token))
    assert ana_res.status_code == 200
    assert ana_res.json()["totalRevenue"] >= 0
