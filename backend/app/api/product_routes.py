from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload
from ..database import get_db
from ..models.entities import Category, Product
from ..utils.serializers import serialize_category, serialize_product


router = APIRouter(prefix="/api", tags=["catalog"])


@router.get("/categories")
def list_categories(db: Session = Depends(get_db)):
    cats = db.query(Category).options(joinedload(Category.products)).all()
    return {"categories": [serialize_category(c) for c in cats]}


@router.get("/products")
def list_products(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    only3d: bool = Query(default=False),
    sort: str = Query(default="featured"),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Product)
        .options(
            joinedload(Product.category_rel),
            joinedload(Product.inventory),
            joinedload(Product.reviews),
        )
        .filter(Product.is_active == True)  # noqa: E712
    )

    if category and category.lower() != "all":
        query = query.join(Category).filter(Category.slug.ilike(category.strip()))

    if only3d:
        query = query.filter(Product.has_3d_model == True)  # noqa: E712

    products = query.all()

    if q and q.strip():
        needle = q.strip().lower()
        products = [
            p
            for p in products
            if needle in p.name.lower()
            or needle in p.tagline.lower()
            or needle in p.description.lower()
            or (p.category_rel and needle in p.category_rel.slug.lower())
        ]

    if sort == "price-asc":
        products.sort(key=lambda p: p.price)
    elif sort == "price-desc":
        products.sort(key=lambda p: p.price, reverse=True)
    elif sort == "rating":
        products.sort(key=lambda p: p.rating, reverse=True)
    else:
        products.sort(key=lambda p: (not p.is_featured, not p.is_trending, p.price * -1))

    return {"products": [serialize_product(p) for p in products]}


@router.get("/products/{slug}")
def get_product(slug: str, db: Session = Depends(get_db)):
    prod = (
        db.query(Product)
        .options(
            joinedload(Product.category_rel),
            joinedload(Product.inventory),
            joinedload(Product.reviews),
        )
        .filter(Product.slug == slug, Product.is_active == True)  # noqa: E712
        .first()
    )
    if not prod:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found.",
        )
    return {"product": serialize_product(prod)}
