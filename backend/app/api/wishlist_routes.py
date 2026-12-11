from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..database import get_db
from ..models.entities import Product, User, WishlistItem
from ..security.auth import get_current_user


router = APIRouter(prefix="/api/favourites", tags=["favourites"])


@router.get("")
def list_favourites(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(WishlistItem)
        .filter(WishlistItem.user_id == current_user.id)
        .order_by(WishlistItem.created_at.desc())
        .all()
    )
    return {"productIds": [w.product_id for w in items]}


@router.post("/{product_id}")
def toggle_favourite(
    product_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == product_id, Product.is_active == True).first()  # noqa: E712
    if not product:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    existing = (
        db.query(WishlistItem)
        .filter(WishlistItem.user_id == current_user.id, WishlistItem.product_id == product_id)
        .first()
    )
    if existing:
        db.delete(existing)
        saved = False
    else:
        db.add(WishlistItem(user_id=current_user.id, product_id=product_id))
        saved = True

    db.commit()
    all_items = db.query(WishlistItem).filter(WishlistItem.user_id == current_user.id).all()
    return {"saved": saved, "productIds": [w.product_id for w in all_items]}
