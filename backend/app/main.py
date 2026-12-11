from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api import (
    admin_routes,
    auth_routes,
    bag_routes,
    n8n_webhook_routes,
    order_routes,
    product_routes,
    security_lab_routes,
    support_routes,
    wishlist_routes,
)
from .config import settings
from .database import Base, SessionLocal, engine
from .services.seed import seed_database
from .utils.logging_config import logger


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing ShopSphere SQLite schema and seed data")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield
    logger.info("Shutting down ShopSphere backend")


app = FastAPI(
    title=settings.APP_NAME,
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_routes.router)
app.include_router(product_routes.router)
app.include_router(bag_routes.router)
app.include_router(wishlist_routes.router)
app.include_router(order_routes.router)
app.include_router(support_routes.router)
app.include_router(admin_routes.router)
app.include_router(n8n_webhook_routes.router)
app.include_router(security_lab_routes.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "currency": "INR",
        "securityLabEnabled": settings.ENABLE_SECURITY_LAB,
    }
