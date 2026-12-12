from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.mysql import DATETIME as MySQLDateTime
from sqlalchemy.orm import relationship
from ..database import Base


UTCDateTime = DateTime(timezone=True).with_variant(MySQLDateTime(fsp=6), "mysql")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, nullable=False, index=True)
    phone = Column(String(20), nullable=False, default="+919800000000")
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="customer", index=True)
    tier = Column(String(60), nullable=False, default="Sphere Studio Member")
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    cart = relationship("Cart", back_populates="user", uselist=False, cascade="all, delete-orphan")
    addresses = relationship("Address", back_populates="user", cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="user", cascade="all, delete-orphan")
    wishlist_items = relationship("WishlistItem", back_populates="user", cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="user")


class Category(Base):
    __tablename__ = "categories"

    id = Column(String(40), primary_key=True)
    slug = Column(String(60), unique=True, nullable=False, index=True)
    title = Column(String(100), nullable=False)
    subtitle = Column(String(140), nullable=False)
    description = Column(Text, nullable=False)
    image = Column(String(255), nullable=False)
    accent_label = Column(String(80), nullable=False)

    products = relationship("Product", back_populates="category_rel")


class Product(Base):
    __tablename__ = "products"

    id = Column(String(50), primary_key=True)
    slug = Column(String(120), unique=True, nullable=False, index=True)
    name = Column(String(160), nullable=False, index=True)
    tagline = Column(String(260), nullable=False)
    category_id = Column(String(40), ForeignKey("categories.id"), nullable=False, index=True)
    price = Column(Integer, CheckConstraint("price >= 0"), nullable=False)
    compare_at_price = Column(Integer, nullable=True)
    badge = Column(String(60), nullable=True)
    rating = Column(Float, nullable=False, default=4.8)
    review_count = Column(Integer, nullable=False, default=0)
    sku = Column(String(60), unique=True, nullable=False, index=True)
    is_featured = Column(Boolean, nullable=False, default=False)
    is_trending = Column(Boolean, nullable=False, default=False)
    has_3d_model = Column(Boolean, nullable=False, default=False)
    model_3d_type = Column(String(60), nullable=False, default="desk-monolith")
    hero_image = Column(String(255), nullable=False)
    gallery_json = Column(JSON, nullable=False, default=list)
    finishes_json = Column(JSON, nullable=False, default=list)
    capacities_json = Column(JSON, nullable=True)
    description = Column(Text, nullable=False)
    highlights_json = Column(JSON, nullable=False, default=list)
    specs_json = Column(JSON, nullable=False, default=list)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    category_rel = relationship("Category", back_populates="products")
    inventory = relationship("Inventory", back_populates="product", uselist=False, cascade="all, delete-orphan")
    reviews = relationship("Review", back_populates="product", cascade="all, delete-orphan")


class Inventory(Base):
    __tablename__ = "inventory"

    id = Column(Integer, primary_key=True)
    product_id = Column(String(50), ForeignKey("products.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    quantity = Column(Integer, CheckConstraint("quantity >= 0"), nullable=False, default=0)
    low_stock_threshold = Column(Integer, nullable=False, default=20)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    product = relationship("Product", back_populates="inventory")


class Cart(Base):
    __tablename__ = "carts"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="cart")
    items = relationship("CartItem", back_populates="cart", cascade="all, delete-orphan")


class CartItem(Base):
    __tablename__ = "cart_items"
    __table_args__ = (
        UniqueConstraint("cart_id", "product_id", "finish_id", "capacity", name="uq_cart_variant"),
    )

    id = Column(Integer, primary_key=True)
    cart_id = Column(Integer, ForeignKey("carts.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(String(50), ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    finish_id = Column(String(60), nullable=False, default="default")
    capacity = Column(String(60), nullable=False, default="")
    quantity = Column(Integer, CheckConstraint("quantity > 0"), nullable=False, default=1)

    cart = relationship("Cart", back_populates="items")
    product = relationship("Product")


class Address(Base):
    __tablename__ = "addresses"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_name = Column(String(120), nullable=False)
    mobile = Column(String(20), nullable=False)
    house_flat = Column(String(160), nullable=False)
    street = Column(String(180), nullable=False)
    area = Column(String(160), nullable=False)
    city = Column(String(100), nullable=False)
    state = Column(String(100), nullable=False)
    pin_code = Column(String(10), nullable=False)
    country = Column(String(60), nullable=False, default="India")
    is_default = Column(Boolean, nullable=False, default=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    user = relationship("User", back_populates="addresses")


class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True)
    order_number = Column(String(40), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(40), nullable=False, default="Processing", index=True)
    subtotal_inr = Column(Integer, nullable=False)
    shipping_inr = Column(Integer, nullable=False, default=0)
    gst_inr = Column(Integer, nullable=False, default=0)
    total_inr = Column(Integer, nullable=False)
    shipping_name = Column(String(120), nullable=False)
    shipping_mobile = Column(String(20), nullable=False)
    shipping_address_snapshot = Column(Text, nullable=False)
    address_json = Column(JSON, nullable=False, default=dict)
    idempotency_key = Column(String(120), unique=True, nullable=True, index=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False, index=True)
    updated_at = Column(UTCDateTime, default=utcnow, onupdate=utcnow, nullable=False)

    user = relationship("User", back_populates="orders")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    payments = relationship("Payment", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(String(50), ForeignKey("products.id"), nullable=False)
    product_name_snapshot = Column(String(160), nullable=False)
    finish_name_snapshot = Column(String(100), nullable=False)
    capacity_snapshot = Column(String(60), nullable=True)
    unit_price_inr = Column(Integer, nullable=False)
    quantity = Column(Integer, CheckConstraint("quantity > 0"), nullable=False)
    hero_image_snapshot = Column(String(255), nullable=False)

    order = relationship("Order", back_populates="items")


class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    method = Column(String(30), nullable=False)  # UPI | DEBIT_CARD | CREDIT_CARD | COD
    status = Column(String(30), nullable=False, default="Pending", index=True)  # Pending | Successful | Failed | Refunded
    amount_inr = Column(Integer, nullable=False)
    transaction_ref = Column(String(80), unique=True, nullable=False, index=True)
    is_simulated = Column(Boolean, nullable=False, default=True)
    metadata_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    order = relationship("Order", back_populates="payments")


class Review(Base):
    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True)
    product_id = Column(String(50), ForeignKey("products.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    author_name = Column(String(120), nullable=False)
    author_role = Column(String(120), nullable=False, default="Verified Owner")
    rating = Column(Integer, CheckConstraint("rating >= 1 AND rating <= 5"), nullable=False)
    comment = Column(Text, nullable=False)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    product = relationship("Product", back_populates="reviews")
    user = relationship("User", back_populates="reviews")


class WishlistItem(Base):
    __tablename__ = "wishlist_items"
    __table_args__ = (
        UniqueConstraint("user_id", "product_id", name="uq_user_wishlist"),
    )

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    product_id = Column(String(50), ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    user = relationship("User", back_populates="wishlist_items")
    product = relationship("Product")


class AutomationExecution(Base):
    __tablename__ = "automation_executions"

    id = Column(Integer, primary_key=True)
    workflow_key = Column(String(80), nullable=False, index=True)
    workflow_name = Column(String(160), nullable=False)
    n8n_workflow_id = Column(String(80), nullable=False)
    n8n_execution_id = Column(String(80), nullable=True, index=True)
    status = Column(String(30), nullable=False, default="pending", index=True)  # pending | success | failed
    source = Column(String(60), nullable=False, default="backend")
    duration_ms = Column(Integer, nullable=True)
    request_payload = Column(JSON, nullable=False, default=dict)
    response_payload = Column(JSON, nullable=False, default=dict)
    error_message = Column(Text, nullable=True)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False, index=True)


class SecurityTestResult(Base):
    __tablename__ = "security_test_results"

    id = Column(Integer, primary_key=True)
    scenario_key = Column(String(60), nullable=False, index=True)
    mode = Column(String(30), nullable=False)  # vulnerable | secured
    attack_detected = Column(Boolean, nullable=False, default=False)
    blocked = Column(Boolean, nullable=False, default=False)
    http_status = Column(Integer, nullable=False)
    summary = Column(Text, nullable=False)
    evidence_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False, index=True)


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True)
    actor = Column(String(160), nullable=False)
    action = Column(String(100), nullable=False, index=True)
    target = Column(String(120), nullable=False)
    detail = Column(Text, nullable=False)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False, index=True)


class ProcessedIdempotencyKey(Base):
    __tablename__ = "processed_idempotency_keys"

    id = Column(Integer, primary_key=True)
    scope = Column(String(60), nullable=False)
    key = Column(String(140), nullable=False)
    response_json = Column(JSON, nullable=False, default=dict)
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("scope", "key", name="uq_scope_idempotency_key"),
        Index("ix_idempotency_scope_key", "scope", "key"),
    )


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id = Column(Integer, primary_key=True)
    order_number = Column(String(40), nullable=False, index=True)
    recipient = Column(String(180), nullable=False)
    channel = Column(String(40), nullable=False, default="simulated_log")
    subject = Column(String(200), nullable=False)
    body = Column(Text, nullable=False)
    delivery_status = Column(String(40), nullable=False, default="simulated_logged")
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)


class SupportInteraction(Base):
    __tablename__ = "support_interactions"

    id = Column(Integer, primary_key=True)
    user_email = Column(String(180), nullable=True)
    user_message = Column(Text, nullable=False)
    assistant_reply = Column(Text, nullable=False)
    injection_flagged = Column(Boolean, nullable=False, default=False)
    mode = Column(String(40), nullable=False, default="deterministic")
    created_at = Column(UTCDateTime, default=utcnow, nullable=False)


class RevokedToken(Base):
    __tablename__ = "revoked_tokens"

    id = Column(Integer, primary_key=True)
    jti = Column(String(64), unique=True, nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    expires_at = Column(UTCDateTime, nullable=False)
    revoked_at = Column(UTCDateTime, default=utcnow, nullable=False)
