from conftest import auth_headers


def test_product_listing_search_and_category_filtering(client):
    all_res = client.get("/api/products")
    assert all_res.status_code == 200
    products = all_res.json()["products"]
    assert len(products) >= 8

    search_res = client.get("/api/products", params={"q": "Vision"})
    assert search_res.status_code == 200
    assert any(p["slug"] == "sphere-vision-x1" for p in search_res.json()["products"])

    cat_res = client.get("/api/products", params={"category": "Audio"})
    assert cat_res.status_code == 200
    assert all(p["category"] == "Audio" for p in cat_res.json()["products"])


def test_bag_stock_validation_order_payment_and_inventory_deduction(client):
    # Login seeded customer
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "aarav.sharma@shopsphere.in",
            "password": "SphereCust#2026",
        },
    )
    assert login_res.status_code == 200
    token = login_res.json()["accessToken"]

    # Check initial stock of Sphere Desk Monolith
    prod_before = client.get("/api/products/sphere-desk-monolith").json()["product"]
    initial_stock = prod_before["stock"]

    # Reject quantity exceeding stock
    over_res = client.post(
        "/api/bag/items",
        headers=auth_headers(token),
        json={
            "productId": prod_before["id"],
            "finishId": "glacier-silver",
            "quantity": initial_stock + 5,
        },
    )
    assert over_res.status_code in (409, 422)

    # Add 2 units validly
    add_res = client.post(
        "/api/bag/items",
        headers=auth_headers(token),
        json={
            "productId": prod_before["id"],
            "finishId": "glacier-silver",
            "quantity": 2,
        },
    )
    assert add_res.status_code == 201
    assert add_res.json()["count"] >= 2

    # Place order with simulated UPI payment
    order_res = client.post(
        "/api/orders",
        headers=auth_headers(token),
        json={
            "address": {
                "customerName": "Aarav Sharma",
                "mobile": "+919820145678",
                "houseFlat": "Flat 904, Skyview Towers",
                "street": "100 Feet Road",
                "area": "Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "aarav@okicici",
            "simulateOutcome": "auto",
            "idempotencyKey": "pytest-order-upi-001",
        },
    )
    assert order_res.status_code == 201
    payload = order_res.json()
    assert payload["payment"]["status"] == "Successful"
    assert payload["payment"]["isSimulated"] is True
    order_number = payload["order"]["orderNumber"]

    # Verify inventory deducted by 2
    prod_after = client.get("/api/products/sphere-desk-monolith").json()["product"]
    assert prod_after["stock"] == initial_stock - 2

    # Verify order tracking endpoint
    track_res = client.get(f"/api/orders/{order_number}", headers=auth_headers(token))
    assert track_res.status_code == 200
    assert track_res.json()["order"]["orderNumber"] == order_number


def test_simulated_payment_failure_does_not_deduct_stock(client):
    login_res = client.post(
        "/api/auth/login",
        json={
            "email": "aarav.sharma@shopsphere.in",
            "password": "SphereCust#2026",
        },
    )
    token = login_res.json()["accessToken"]
    prod_before = client.get("/api/products/sphere-buds-pro").json()["product"]

    client.post(
        "/api/bag/items",
        headers=auth_headers(token),
        json={"productId": prod_before["id"], "finishId": "glacier-pearl", "quantity": 1},
    )

    fail_order = client.post(
        "/api/orders",
        headers=auth_headers(token),
        json={
            "address": {
                "customerName": "Aarav Sharma",
                "mobile": "+919820145678",
                "houseFlat": "Flat 904",
                "street": "100 Feet Road",
                "area": "Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "test@fail",
            "simulateOutcome": "fail",
        },
    )
    assert fail_order.status_code == 201
    assert fail_order.json()["payment"]["status"] == "Failed"
    assert fail_order.json()["order"]["status"] == "Payment Failed"

    # Stock unchanged after failed payment
    prod_after = client.get("/api/products/sphere-buds-pro").json()["product"]
    assert prod_after["stock"] == prod_before["stock"]
