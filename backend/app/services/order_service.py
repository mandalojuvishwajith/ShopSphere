import uuid
from typing import Optional, Tuple
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..models.entities import (
    Address,
    AuditLog,
    Cart,
    CartItem,
    Inventory,
    Order,
    OrderItem,
    Payment,
    Product,
    User,
)
from ..schemas.schemas import PlaceOrderRequest
from .payment_service import execute_simulated_payment, validate_submitted_payment_details


def create_order_atomic(
    db: Session,
    user: User,
    req: PlaceOrderRequest,
) -> Tuple[Order, Payment]:
    scoped_idempotency = f"{user.id}:{req.idempotencyKey}" if req.idempotencyKey else None
    if scoped_idempotency:
        existing_order = (
            db.query(Order)
            .filter(Order.idempotency_key == scoped_idempotency, Order.user_id == user.id)
            .first()
        )
        if existing_order:
            latest_payment = (
                db.query(Payment)
                .filter(Payment.order_id == existing_order.id)
                .order_by(Payment.id.desc())
                .first()
            )
            return existing_order, latest_payment

    cart = db.query(Cart).filter(Cart.user_id == user.id).first()
    if not cart or not cart.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your shopping bag is empty.",
        )

    cart_items = (
        db.query(CartItem)
        .filter(CartItem.cart_id == cart.id)
        .order_by(CartItem.product_id, CartItem.id)
        .all()
    )
    if not cart_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your shopping bag is empty.",
        )

    subtotal_inr = 0
    order_items_buffer = []
    inventory_by_product: dict[str, tuple[Optional[Inventory], int]] = {}

    # Validate products & deduct stock atomically
    for item in cart_items:
        product = db.query(Product).filter(Product.id == item.product_id, Product.is_active == True).first()  # noqa: E712
        if not product:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Product {item.product_id} is no longer available.",
            )
        inv = (
            db.query(Inventory)
            .filter(Inventory.product_id == product.id)
            .with_for_update()
            .first()
        )
        requested = inventory_by_product.get(product.id, (inv, 0))[1] + item.quantity
        inventory_by_product[product.id] = (inv, requested)

        # Deduct stock only if simulated payment does not fail upfront
        finish_name = "Standard Finish"
        for fin in product.finishes_json or []:
            if fin.get("id") == item.finish_id:
                finish_name = fin.get("name", finish_name)
                break

        subtotal_inr += product.price * item.quantity
        order_items_buffer.append((product, inv, item, finish_name))

    for product_id, (inv, requested) in inventory_by_product.items():
        available = inv.quantity if inv else 0
        if available < requested:
            product = next(product for product, _, _, _ in order_items_buffer if product.id == product_id)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Insufficient stock for {product.name}: requested {requested}, available {available}.",
            )

    validate_submitted_payment_details(
        method=req.paymentMethod,
        upi_id=req.upiId,
        card_last4=req.cardLast4,
    )

    shipping_inr = 299 if req.shippingTier == "priority" else 0
    gst_inr = round(subtotal_inr * 0.18)
    total_inr = subtotal_inr + shipping_inr + gst_inr

    addr = req.address
    formatted_address = (
        f"{addr.houseFlat}, {addr.street}, {addr.area}, "
        f"{addr.city}, {addr.state} - {addr.pinCode}, {addr.country}"
    )

    order_number = f"SS-IN-2026-{uuid.uuid4().hex[:6].upper()}"
    order = Order(
        order_number=order_number,
        user_id=user.id,
        status="Processing",
        subtotal_inr=subtotal_inr,
        shipping_inr=shipping_inr,
        gst_inr=gst_inr,
        total_inr=total_inr,
        shipping_name=addr.customerName,
        shipping_mobile=addr.mobile,
        shipping_address_snapshot=formatted_address,
        address_json=addr.model_dump(),
        idempotency_key=scoped_idempotency,
    )
    try:
        db.add(order)
        db.flush()

        for product, inv, item, finish_name in order_items_buffer:
            db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=product.id,
                    product_name_snapshot=product.name,
                    finish_name_snapshot=finish_name,
                    capacity_snapshot=item.capacity or None,
                    unit_price_inr=product.price,
                    quantity=item.quantity,
                    hero_image_snapshot=product.hero_image,
                )
            )

        payment = execute_simulated_payment(
            db=db,
            order=order,
            method=req.paymentMethod,
            upi_id=req.upiId,
            card_last4=req.cardLast4,
            simulate_outcome=req.simulateOutcome or "auto",
        )

        # Deduct inventory and clear cart ONLY when payment is Successful or COD Pending
        if payment.status in ("Successful", "Pending"):
            for inv, requested in inventory_by_product.values():
                if inv is not None:
                    inv.quantity -= requested
            db.query(CartItem).filter(CartItem.cart_id == cart.id).delete()

        # Save/update default address
        existing_addr = db.query(Address).filter(Address.user_id == user.id, Address.is_default == True).first()  # noqa: E712
        if existing_addr:
            existing_addr.customer_name = addr.customerName
            existing_addr.mobile = addr.mobile
            existing_addr.house_flat = addr.houseFlat
            existing_addr.street = addr.street
            existing_addr.area = addr.area
            existing_addr.city = addr.city
            existing_addr.state = addr.state
            existing_addr.pin_code = addr.pinCode
            existing_addr.country = addr.country
        else:
            db.add(
                Address(
                    user_id=user.id,
                    customer_name=addr.customerName,
                    mobile=addr.mobile,
                    house_flat=addr.houseFlat,
                    street=addr.street,
                    area=addr.area,
                    city=addr.city,
                    state=addr.state,
                    pin_code=addr.pinCode,
                    country=addr.country,
                    is_default=True,
                )
            )

        db.add(
            AuditLog(
                actor=user.email,
                action="ORDER_CREATED",
                target=order.order_number,
                detail=f"Order {order.order_number} created ({payment.status}), Total=INR {total_inr}",
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        if scoped_idempotency:
            existing_order = (
                db.query(Order)
                .filter(Order.idempotency_key == scoped_idempotency, Order.user_id == user.id)
                .first()
            )
            if existing_order:
                latest_payment = (
                    db.query(Payment)
                    .filter(Payment.order_id == existing_order.id)
                    .order_by(Payment.id.desc())
                    .first()
                )
                return existing_order, latest_payment
        raise
    except Exception:
        db.rollback()
        raise

    db.refresh(order)
    db.refresh(payment)
    return order, payment
