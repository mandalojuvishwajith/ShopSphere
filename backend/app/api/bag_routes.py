from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from ..database import get_db
from ..models.entities import Cart, CartItem, Inventory, Product, User
from ..schemas.schemas import BagItemAddRequest, BagItemUpdateRequest
from ..security.auth import get_current_user
from ..utils.serializers import serialize_product


router = APIRouter(prefix="/api/bag", tags=["bag"])


def _get_or_create_cart(db: Session, user: User) -> Cart:
    cart = (
        db.query(Cart)
        .options(
            joinedload(Cart.items)
            .joinedload(CartItem.product)
            .joinedload(Product.inventory),
            joinedload(Cart.items)
            .joinedload(CartItem.product)
            .joinedload(Product.category_rel),
        )
        .filter(Cart.user_id == user.id)
        .first()
    )
    if not cart:
        cart = Cart(user_id=user.id)
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def _serialize_bag(cart: Cart):
    items_out = []
    subtotal = 0
    count = 0
    for item in cart.items:
        if not item.product or not item.product.is_active:
            continue
        subtotal += item.product.price * item.quantity
        count += item.quantity
        items_out.append(
            {
                "id": item.id,
                "productId": item.product_id,
                "finishId": item.finish_id,
                "capacity": item.capacity or None,
                "quantity": item.quantity,
                "product": serialize_product(item.product),
            }
        )
    return {"items": items_out, "subtotal": subtotal, "count": count}


@router.get("")
def get_bag(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cart = _get_or_create_cart(db, current_user)
    return _serialize_bag(cart)


@router.post("/items", status_code=status.HTTP_201_CREATED)
def add_bag_item(
    payload: BagItemAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = (
        db.query(Product)
        .filter(Product.id == payload.productId, Product.is_active == True)  # noqa: E712
        .first()
    )
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    inv = db.query(Inventory).filter(Inventory.product_id == product.id).first()
    available = inv.quantity if inv else 0
    if available <= 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{product.name} is currently out of stock.",
        )

    cart = _get_or_create_cart(db, current_user)
    cap = payload.capacity or ""
    existing = (
        db.query(CartItem)
        .filter(
            CartItem.cart_id == cart.id,
            CartItem.product_id == payload.productId,
            CartItem.finish_id == payload.finishId,
            CartItem.capacity == cap,
        )
        .first()
    )

    desired_qty = (existing.quantity if existing else 0) + payload.quantity
    if desired_qty > available:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {available} units of {product.name} are available in stock.",
        )

    if existing:
        existing.quantity = min(10, desired_qty)
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=payload.productId,
                finish_id=payload.finishId,
                capacity=cap,
                quantity=min(10, payload.quantity),
            )
        )

    db.commit()
    db.expire_all()
    return _serialize_bag(_get_or_create_cart(db, current_user))


@router.patch("/items/{item_id}")
def update_bag_item(
    item_id: int,
    payload: BagItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = _get_or_create_cart(db, current_user)
    item = (
        db.query(CartItem)
        .filter(CartItem.id == item_id, CartItem.cart_id == cart.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bag item not found.")

    if payload.quantity <= 0:
        db.delete(item)
        db.commit()
        db.expire_all()
        return _serialize_bag(_get_or_create_cart(db, current_user))

    inv = db.query(Inventory).filter(Inventory.product_id == item.product_id).first()
    available = inv.quantity if inv else 0
    if payload.quantity > available:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {available} units available in stock.",
        )

    item.quantity = payload.quantity
    db.commit()
    db.expire_all()
    return _serialize_bag(_get_or_create_cart(db, current_user))


@router.delete("/items/{item_id}")
def delete_bag_item(
    item_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cart = _get_or_create_cart(db, current_user)
    item = (
        db.query(CartItem)
        .filter(CartItem.id == item_id, CartItem.cart_id == cart.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Bag item not found.")
    db.delete(item)
    db.commit()
    db.expire_all()
    return _serialize_bag(_get_or_create_cart(db, current_user))
