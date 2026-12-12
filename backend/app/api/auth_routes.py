from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from ..database import get_db
from ..models.entities import Address, AuditLog, Cart, User
from ..schemas.schemas import (
    IndianAddressIn,
    LoginRequest,
    ProfileUpdateRequest,
    RegisterRequest,
)
from ..security.auth import (
    bearer_scheme,
    create_access_token,
    get_current_user,
    hash_password,
    revoke_token,
    verify_password,
)
from ..utils.serializers import serialize_user


router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    # Role is strictly assigned as 'customer' server-side
    user = User(
        name=payload.name.strip(),
        email=payload.email.lower().strip(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role="customer",
        tier="Sphere Studio Member",
    )
    db.add(user)
    db.flush()
    db.add(Cart(user_id=user.id))
    db.add(
        AuditLog(
            actor=user.email,
            action="USER_REGISTERED",
            target=f"user:{user.id}",
            detail="New customer registered with role=customer",
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": serialize_user(user),
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact support.",
        )

    db.add(
        AuditLog(
            actor=user.email,
            action="USER_LOGIN",
            target=f"user:{user.id}",
            detail=f"Authenticated login (role={user.role})",
        )
    )
    db.commit()

    token = create_access_token(user)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": serialize_user(user),
    }


@router.post("/admin/login")
def admin_login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid administrator email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator account is inactive.",
        )
    if user.role != "admin":
        db.add(
            AuditLog(
                actor=user.email,
                action="ADMIN_LOGIN_DENIED",
                target=f"user:{user.id}",
                detail="Customer attempted admin portal login",
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges required. Customer accounts cannot access the admin portal.",
        )

    db.add(
        AuditLog(
            actor=user.email,
            action="ADMIN_LOGIN",
            target=f"user:{user.id}",
            detail="Verified administrator session started",
        )
    )
    db.commit()

    token = create_access_token(user)
    return {
        "accessToken": token,
        "tokenType": "bearer",
        "user": serialize_user(user),
    }


@router.post("/logout")
def logout(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        revoke_token(db, credentials.credentials, current_user.id)
    db.add(
        AuditLog(
            actor=current_user.email,
            action="USER_LOGOUT",
            target=f"user:{current_user.id}",
            detail=f"Session signed out and token revoked (role={current_user.role})",
        )
    )
    db.commit()
    return {"message": "Signed out successfully."}


@router.get("/me")
def me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    default_addr = (
        db.query(Address)
        .filter(Address.user_id == current_user.id, Address.is_default == True)  # noqa: E712
        .first()
    )
    address_out = None
    if default_addr:
        address_out = {
            "id": default_addr.id,
            "customerName": default_addr.customer_name,
            "mobile": default_addr.mobile,
            "houseFlat": default_addr.house_flat,
            "street": default_addr.street,
            "area": default_addr.area,
            "city": default_addr.city,
            "state": default_addr.state,
            "pinCode": default_addr.pin_code,
            "country": default_addr.country,
        }
    return {
        "user": serialize_user(current_user),
        "defaultAddress": address_out,
    }


@router.patch("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone
    db.commit()
    db.refresh(current_user)
    return {"user": serialize_user(current_user)}


@router.put("/address")
def upsert_address(
    payload: IndianAddressIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    addr = (
        db.query(Address)
        .filter(Address.user_id == current_user.id, Address.is_default == True)  # noqa: E712
        .first()
    )
    if addr:
        addr.customer_name = payload.customerName
        addr.mobile = payload.mobile
        addr.house_flat = payload.houseFlat
        addr.street = payload.street
        addr.area = payload.area
        addr.city = payload.city
        addr.state = payload.state
        addr.pin_code = payload.pinCode
        addr.country = "India"
    else:
        addr = Address(
            user_id=current_user.id,
            customer_name=payload.customerName,
            mobile=payload.mobile,
            house_flat=payload.houseFlat,
            street=payload.street,
            area=payload.area,
            city=payload.city,
            state=payload.state,
            pin_code=payload.pinCode,
            country="India",
            is_default=True,
        )
        db.add(addr)
    db.commit()
    db.refresh(addr)
    return {
        "defaultAddress": {
            "id": addr.id,
            "customerName": addr.customer_name,
            "mobile": addr.mobile,
            "houseFlat": addr.house_flat,
            "street": addr.street,
            "area": addr.area,
            "city": addr.city,
            "state": addr.state,
            "pinCode": addr.pin_code,
            "country": addr.country,
        }
    }
