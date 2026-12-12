import re
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator


INDIAN_MOBILE_RE = re.compile(r"^\+91[6-9]\d{9}$")
INDIAN_PIN_RE = re.compile(r"^[1-9]\d{5}$")


def _normalize_mobile(v: str) -> str:
    digits = re.sub(r"\D", "", v or "")
    if digits.startswith("91") and len(digits) == 12:
        return f"+91{digits[2:]}"
    if len(digits) == 10:
        return f"+91{digits}"
    return v.strip()


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=8, max_length=128)
    confirmPassword: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        norm = _normalize_mobile(v)
        if not INDIAN_MOBILE_RE.match(norm):
            raise ValueError("Enter a valid Indian mobile number (+91 followed by 10 digits).")
        return norm

    @field_validator("password")
    @classmethod
    def validate_password_length(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must not exceed 72 UTF-8 bytes.")
        return value

    @model_validator(mode="after")
    def validate_passwords_match(self):
        if self.confirmPassword is not None and self.password != self.confirmPassword:
            raise ValueError("Password and confirm password do not match.")
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, min_length=10, max_length=20)

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        norm = _normalize_mobile(v)
        if not INDIAN_MOBILE_RE.match(norm):
            raise ValueError("Enter a valid Indian mobile number (+91 followed by 10 digits).")
        return norm


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    phone: str
    role: str
    tier: str
    createdAt: str


class AuthResponse(BaseModel):
    accessToken: str
    tokenType: str = "bearer"
    user: UserOut


class BagItemAddRequest(BaseModel):
    productId: str
    finishId: str = "default"
    capacity: Optional[str] = ""
    quantity: int = Field(default=1, ge=1, le=10)


class BagItemUpdateRequest(BaseModel):
    quantity: int = Field(ge=0, le=10)


class IndianAddressIn(BaseModel):
    customerName: str = Field(min_length=2, max_length=120)
    mobile: str
    houseFlat: str = Field(min_length=1, max_length=160)
    street: str = Field(min_length=2, max_length=180)
    area: str = Field(min_length=2, max_length=160)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pinCode: str
    country: str = Field(default="India")

    @field_validator("mobile")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        norm = _normalize_mobile(v)
        if not INDIAN_MOBILE_RE.match(norm):
            raise ValueError("Mobile number must be a valid Indian +91 10-digit number.")
        return norm

    @field_validator("pinCode")
    @classmethod
    def validate_pin(cls, v: str) -> str:
        pin = v.strip()
        if not INDIAN_PIN_RE.match(pin):
            raise ValueError("PIN code must be a valid 6-digit Indian postal code.")
        return pin

    @field_validator("country")
    @classmethod
    def validate_country(cls, v: str) -> str:
        val = (v or "India").strip()
        if val.lower() != "india":
            raise ValueError("ShopSphere India currently dispatches exclusively within India.")
        return "India"


class PlaceOrderRequest(BaseModel):
    address: IndianAddressIn
    shippingTier: Literal["express", "priority"] = "express"
    paymentMethod: Literal["UPI", "DEBIT_CARD", "CREDIT_CARD", "COD"]
    upiId: Optional[str] = None
    cardLast4: Optional[str] = None
    simulateOutcome: Optional[Literal["auto", "fail"]] = "auto"
    idempotencyKey: Optional[str] = None


class PaymentProcessRequest(BaseModel):
    paymentMethod: Literal["UPI", "DEBIT_CARD", "CREDIT_CARD", "COD"]
    upiId: Optional[str] = None
    cardLast4: Optional[str] = None
    simulateOutcome: Optional[Literal["auto", "fail"]] = "auto"


class StockAdjustRequest(BaseModel):
    delta: int = Field(ge=-500, le=500)


class ProductCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    slug: str = Field(min_length=2, max_length=120)
    tagline: str = Field(min_length=4, max_length=260)
    category: str
    price: int = Field(ge=1)
    compareAtPrice: Optional[int] = Field(default=None, ge=1)
    badge: Optional[str] = None
    sku: str = Field(min_length=3, max_length=60)
    stock: int = Field(default=20, ge=0)
    heroImage: str = "/images/sphere-desk.jpg"
    description: str = Field(min_length=10)


class ProductUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=160)
    tagline: Optional[str] = Field(default=None, min_length=4, max_length=260)
    category: Optional[str] = None
    price: Optional[int] = Field(default=None, ge=1)
    compareAtPrice: Optional[int] = Field(default=None, ge=1)
    badge: Optional[str] = None
    stock: Optional[int] = Field(default=None, ge=0)
    heroImage: Optional[str] = None
    description: Optional[str] = Field(default=None, min_length=10)


class UserManageRequest(BaseModel):
    isActive: Optional[bool] = None
    tier: Optional[str] = Field(default=None, min_length=2, max_length=60)


class OrderStatusUpdateRequest(BaseModel):
    status: Literal["Processing", "Confirmed", "Packed", "In Transit", "Delivered", "Cancelled", "Payment Failed"]


class SupportChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    orderNumber: Optional[str] = None


class WorkflowTriggerRequest(BaseModel):
    payload: Dict[str, Any] = Field(default_factory=dict)


class NotificationCallbackRequest(BaseModel):
    orderNumber: str = Field(min_length=1, max_length=40)
    recipient: str = Field(min_length=3, max_length=180)
    status: str = Field(min_length=1, max_length=40)

    @field_validator("orderNumber", "recipient", "status")
    @classmethod
    def reject_blank_callback_values(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("This value cannot be blank.")
        return normalized


class SecurityLabRunRequest(BaseModel):
    scenarioKey: Literal["webhook_spoofing", "replay_attack", "prompt_injection"]
    mode: Literal["vulnerable", "secured"]
    customPayload: Optional[Dict[str, Any]] = None
