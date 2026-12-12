from conftest import auth_headers
from app.database import SessionLocal
from app.models.entities import Inventory, Order, Payment


def test_health_checks_database_connection(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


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


def test_order_checks_combined_stock_across_cart_variants(client):
    registration = client.post(
        "/api/auth/register",
        json={
            "name": "Variant Buyer",
            "email": "variant-buyer@example.in",
            "phone": "+919811223355",
            "password": "StrongPassword#1",
        },
    )
    token = registration.json()["accessToken"]
    product = client.get("/api/products/sphere-desk-monolith").json()["product"]

    with SessionLocal() as db:
        inventory = db.query(Inventory).filter(Inventory.product_id == product["id"]).one()
        inventory.quantity = 3
        db.commit()

    for finish_id in ("finish-a", "finish-b"):
        added = client.post(
            "/api/bag/items",
            headers=auth_headers(token),
            json={"productId": product["id"], "finishId": finish_id, "quantity": 2},
        )
        assert added.status_code == 201

    response = client.post(
        "/api/orders",
        headers=auth_headers(token),
        json={
            "address": {
                "customerName": "Variant Buyer",
                "mobile": "+919811223355",
                "houseFlat": "12 Test Road",
                "street": "Market Street",
                "area": "Central",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
            "shippingTier": "express",
            "paymentMethod": "UPI",
        },
    )
    assert response.status_code == 409
    assert "requested 4, available 3" in response.json()["detail"]


def test_categories_detail_sorting_and_3d_filtering(client):
    cat_res = client.get("/api/categories")
    assert cat_res.status_code == 200
    categories = cat_res.json()["categories"]
    assert len(categories) == 6
    assert {c["slug"] for c in categories} == {
        "Spatial",
        "Audio",
        "Computing",
        "Wearables",
        "Home",
        "Accessories",
    }

    detail_ok = client.get("/api/products/sphere-vision-x1")
    assert detail_ok.status_code == 200
    assert detail_ok.json()["product"]["slug"] == "sphere-vision-x1"

    detail_404 = client.get("/api/products/invalid-product-slug-999")
    assert detail_404.status_code == 404

    only3d_res = client.get("/api/products", params={"only3d": "true"})
    assert only3d_res.status_code == 200
    only3d_items = only3d_res.json()["products"]
    assert len(only3d_items) > 0
    assert all(p["has3DModel"] is True for p in only3d_items)

    asc_res = client.get("/api/products", params={"sort": "price-asc"})
    assert asc_res.status_code == 200
    asc_prices = [p["price"] for p in asc_res.json()["products"]]
    assert asc_prices == sorted(asc_prices)

    desc_res = client.get("/api/products", params={"sort": "price-desc"})
    assert desc_res.status_code == 200
    desc_prices = [p["price"] for p in desc_res.json()["products"]]
    assert desc_prices == sorted(desc_prices, reverse=True)

    combo_res = client.get(
        "/api/products",
        params={"category": "Audio", "only3d": "true", "sort": "rating"},
    )
    assert combo_res.status_code == 200
    combo_items = combo_res.json()["products"]
    assert len(combo_items) == 1
    assert combo_items[0]["slug"] == "sphere-studio-acoustics"


def test_payment_retry_validation_and_guest_wishlist_sync_semantics(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Retry Tester",
            "email": "retry-tester@example.in",
            "phone": "+919822334455",
            "password": "StrongPassword#1",
            "confirmPassword": "StrongPassword#1",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["accessToken"]
    headers = auth_headers(token)

    # Seed an existing authenticated favourite and verify missing guest fav syncs without toggling off existing
    client.post("/api/favourites/prod-vision-pro", headers=headers)
    server_favs = client.get("/api/favourites", headers=headers).json()["productIds"]
    assert "prod-vision-pro" in server_favs

    guest_favs = ["prod-vision-pro", "prod-acoustics-max", "prod-acoustics-max"]
    existing_set = set(server_favs)
    missing = list(dict.fromkeys(pid for pid in guest_favs if pid not in existing_set))
    assert missing == ["prod-acoustics-max"]
    for pid in missing:
        toggle_res = client.post(f"/api/favourites/{pid}", headers=headers)
        assert toggle_res.status_code == 200
        assert toggle_res.json()["saved"] is True

    synced_favs = client.get("/api/favourites", headers=headers).json()["productIds"]
    assert set(synced_favs) == {"prod-vision-pro", "prod-acoustics-max"}

    bad_fav = client.post("/api/favourites/prod-does-not-exist", headers=headers)
    assert bad_fav.status_code == 404

    # Create failed simulated order, then test retry validation and customer-selected payment method
    client.post(
        "/api/bag/items",
        headers=headers,
        json={"productId": "prod-acoustics-max", "finishId": "glacier-silver", "quantity": 1},
    )
    failed_order = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": {
                "customerName": "Retry Tester",
                "mobile": "+919822334455",
                "houseFlat": "10A",
                "street": "MG Road",
                "area": "Indiranagar",
                "city": "Bengaluru",
                "state": "Karnataka",
                "pinCode": "560038",
                "country": "India",
            },
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "retry@fail",
            "simulateOutcome": "auto",
        },
    )
    assert failed_order.status_code == 201
    order_num = failed_order.json()["order"]["orderNumber"]
    assert failed_order.json()["payment"]["status"] == "Failed"

    # Invalid paymentMethod rejected (422)
    invalid_retry = client.post(
        f"/api/orders/{order_num}/pay",
        headers=headers,
        json={"paymentMethod": "INVALID_METHOD"},
    )
    assert invalid_retry.status_code == 422

    # Simulated card failure (cardLast4=0000) stays Failed
    card_fail = client.post(
        f"/api/orders/{order_num}/pay",
        headers=headers,
        json={"paymentMethod": "CREDIT_CARD", "cardLast4": "0000", "simulateOutcome": "auto"},
    )
    assert card_fail.status_code == 200
    assert card_fail.json()["payment"]["status"] == "Failed"

    # Valid customer-selected CREDIT_CARD retry succeeds
    card_ok = client.post(
        f"/api/orders/{order_num}/pay",
        headers=headers,
        json={"paymentMethod": "CREDIT_CARD", "cardLast4": "4821", "simulateOutcome": "auto"},
    )
    assert card_ok.status_code == 200
    assert card_ok.json()["payment"]["method"] == "CREDIT_CARD"
    assert card_ok.json()["payment"]["status"] == "Successful"
    assert card_ok.json()["order"]["status"] == "Confirmed"

    # Second retry after settlement is rejected with 409
    dup_retry = client.post(
        f"/api/orders/{order_num}/pay",
        headers=headers,
        json={"paymentMethod": "UPI", "upiId": "retry@okicici"},
    )
    assert dup_retry.status_code == 409


def _register_and_login(client, email: str, name: str = "Checkout Tester") -> str:
    res = client.post(
        "/api/auth/register",
        json={
            "name": name,
            "email": email,
            "phone": "+919822334466",
            "password": "StrongPassword#1",
            "confirmPassword": "StrongPassword#1",
        },
    )
    assert res.status_code == 201, res.text
    return res.json()["accessToken"]


def _valid_address(overrides: dict | None = None) -> dict:
    addr = {
        "customerName": "Ananya Rao",
        "mobile": "+919822334466",
        "houseFlat": "42B, Prestige Palms",
        "street": "12th Main Road",
        "area": "Indiranagar",
        "city": "Bengaluru",
        "state": "Karnataka",
        "pinCode": "560038",
        "country": "India",
    }
    if overrides:
        addr.update(overrides)
    return addr


def test_debit_credit_cod_and_duplicate_idempotency_checkout_flows(client):
    token = _register_and_login(client, "methods-tester@example.in")
    headers = auth_headers(token)

    # 1. Debit Card success + GST/shipping totals check
    prod = client.get("/api/products/sphere-desk-monolith").json()["product"]
    start_stock = prod["stock"]
    assert client.post(
        "/api/bag/items",
        headers=headers,
        json={"productId": prod["id"], "finishId": "glacier-silver", "quantity": 1},
    ).status_code == 201

    debit_res = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "priority",
            "paymentMethod": "DEBIT_CARD",
            "cardLast4": "4242",
            "simulateOutcome": "auto",
            "idempotencyKey": "debit-idem-001",
        },
    )
    assert debit_res.status_code == 201, debit_res.text
    debit_data = debit_res.json()
    assert debit_data["payment"]["method"] == "DEBIT_CARD"
    assert debit_data["payment"]["status"] == "Successful"
    assert debit_data["order"]["status"] == "Confirmed"
    expected_subtotal = prod["price"]
    expected_shipping = 299
    expected_gst = round(expected_subtotal * 0.18)
    assert debit_data["order"]["subtotal"] == expected_subtotal
    assert debit_data["order"]["shippingFee"] == expected_shipping
    assert debit_data["order"]["gstAmount"] == expected_gst
    assert debit_data["order"]["total"] == expected_subtotal + expected_shipping + expected_gst

    # Duplicate submission with identical idempotencyKey returns existing order without double-deducting stock
    dup_res = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "priority",
            "paymentMethod": "DEBIT_CARD",
            "cardLast4": "4242",
            "simulateOutcome": "auto",
            "idempotencyKey": "debit-idem-001",
        },
    )
    assert dup_res.status_code == 201
    assert dup_res.json()["order"]["orderNumber"] == debit_data["order"]["orderNumber"]
    after_debit = client.get("/api/products/sphere-desk-monolith").json()["product"]
    assert after_debit["stock"] == start_stock - 1

    # 2. Credit Card success
    assert client.post(
        "/api/bag/items",
        headers=headers,
        json={"productId": prod["id"], "finishId": "glacier-silver", "quantity": 1},
    ).status_code == 201
    credit_res = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "express",
            "paymentMethod": "CREDIT_CARD",
            "cardLast4": "4821",
            "simulateOutcome": "auto",
            "idempotencyKey": "credit-idem-001",
        },
    )
    assert credit_res.status_code == 201, credit_res.text
    assert credit_res.json()["payment"]["method"] == "CREDIT_CARD"
    assert credit_res.json()["payment"]["status"] == "Successful"
    assert credit_res.json()["order"]["status"] == "Confirmed"

    # 3. Cash on Delivery -> Payment Pending, Order Confirmed, stock deducted once
    assert client.post(
        "/api/bag/items",
        headers=headers,
        json={"productId": prod["id"], "finishId": "glacier-silver", "quantity": 1},
    ).status_code == 201
    cod_res = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "express",
            "paymentMethod": "COD",
            "idempotencyKey": "cod-idem-001",
        },
    )
    assert cod_res.status_code == 201, cod_res.text
    cod_data = cod_res.json()
    assert cod_data["payment"]["method"] == "COD"
    assert cod_data["payment"]["status"] == "Pending"
    assert cod_data["order"]["status"] == "Confirmed"
    after_cod = client.get("/api/products/sphere-desk-monolith").json()["product"]
    assert after_cod["stock"] == start_stock - 3


def test_invalid_payment_delivery_and_rollback_behavior(client, monkeypatch):
    token = _register_and_login(client, "validation-rollback@example.in")
    headers = auth_headers(token)
    prod = client.get("/api/products/sphere-buds-pro").json()["product"]
    initial_stock = prod["stock"]

    assert client.post(
        "/api/bag/items",
        headers=headers,
        json={"productId": prod["id"], "finishId": "glacier-pearl", "quantity": 1},
    ).status_code == 201

    with SessionLocal() as db:
        orders_before = db.query(Order).count()
        payments_before = db.query(Payment).count()

    # Invalid delivery details (bad PIN and mobile) rejected with 422
    bad_addr = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address({"pinCode": "01234", "mobile": "12345"}),
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "ananya@oksbi",
        },
    )
    assert bad_addr.status_code == 422

    # Missing/malformed UPI ID rejected with 422
    missing_upi = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "not-a-valid-upi",
        },
    )
    assert missing_upi.status_code == 422

    # Missing/malformed Card digits rejected with 422
    bad_card = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "express",
            "paymentMethod": "DEBIT_CARD",
            "cardLast4": "12",
        },
    )
    assert bad_card.status_code == 422

    # Simulate unexpected failure inside execute_simulated_payment -> transaction rolls back completely
    from app.services import order_service

    def _boom(*args, **kwargs):
        raise RuntimeError("Simulated mid-transaction failure")

    monkeypatch.setattr(order_service, "execute_simulated_payment", _boom)
    try:
        client.post(
            "/api/orders",
            headers=headers,
            json={
                "address": _valid_address(),
                "shippingTier": "express",
                "paymentMethod": "UPI",
                "upiId": "ananya@oksbi",
            },
        )
    except RuntimeError:
        pass
    finally:
        monkeypatch.undo()

    with SessionLocal() as db:
        assert db.query(Order).count() == orders_before
        assert db.query(Payment).count() == payments_before
    prod_after = client.get("/api/products/sphere-buds-pro").json()["product"]
    assert prod_after["stock"] == initial_stock

    # Failed payment followed by successful retry deducts stock exactly once
    fail_res = client.post(
        "/api/orders",
        headers=headers,
        json={
            "address": _valid_address(),
            "shippingTier": "express",
            "paymentMethod": "UPI",
            "upiId": "ananya@fail",
            "simulateOutcome": "auto",
        },
    )
    assert fail_res.status_code == 201
    assert fail_res.json()["payment"]["status"] == "Failed"
    order_num = fail_res.json()["order"]["orderNumber"]
    assert client.get("/api/products/sphere-buds-pro").json()["product"]["stock"] == initial_stock

    retry_res = client.post(
        f"/api/orders/{order_num}/pay",
        headers=headers,
        json={
            "paymentMethod": "UPI",
            "upiId": "ananya@paytm",
            "simulateOutcome": "auto",
        },
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["payment"]["status"] == "Successful"
    assert client.get("/api/products/sphere-buds-pro").json()["product"]["stock"] == initial_stock - 1
