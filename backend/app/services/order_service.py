import uuid
from typing import Tuple
from fastapi import HTTPException, status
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
from .payment_service import execute_simulated_payment


def create_order_atomic(
    db: Session,
    user: User,
    req: PlaceOrderRequest,
) -> Tuple[Order, Payment]:
    # Replay/idempotency check if key provided
    if req.idempotencyKey:
        existing_order = (
            db.query(Order)
            .filter(Order.idempotency_key == req.idempotencyKey, Order.user_id == user.id)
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

    cart_items = db.query(CartItem).filter(CartItem.cart_id == cart.id).all()
    if not cart_items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your shopping bag is empty.",
        )

    subtotal_inr = 0
    order_items_buffer = []

    # Validate products & deduct stock atomically
    for item in cart_items:
        product = db.query(Product).filter(Product.id == item.product_id, Product.is_active == True).first()  # noqa: E712
        if not product:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Product {item.product_id} is no longer available.",
            )
        inv = db.query(Inventory).filter(Inventory.product_id == product.id).first()
        available = inv.quantity if inv else 0
        if available < item.quantity:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Insufficient stock for {product.name}: requested {item.quantity}, available {available}.",
            )

        # Deduct stock only if simulated payment does not fail upfront
        finish_name = "Standard Finish"
        for fin in product.finishes_json or []:
            if fin.get("id") == item.finish_id:
                finish_name = fin.get("name", finish_name)
                break

        subtotal_inr += product.price * item.quantity
        order_items_buffer.append((product, inv, item, finish_name))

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
        idempotency_key=req.idempotencyKey,
    )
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
        for _, inv, item, _ in order_items_buffer:
            inv.quantity -= item.quantity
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
    db.refresh(order)
    db.refresh(payment)
    return order, payment
