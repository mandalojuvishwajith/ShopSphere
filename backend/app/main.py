from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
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
    if settings.ENVIRONMENT.strip().lower() != "production":
        logger.info("Initializing ShopSphere development schema")
        Base.metadata.create_all(bind=engine)
        if settings.SEED_DATABASE:
            db = SessionLocal()
            try:
                seed_database(db)
            finally:
                db.close()
    else:
        logger.info("Production schema management and seeding are handled outside application startup")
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
@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "shopsphere-fastapi"}

@app.middleware("http")
async def add_security_cache_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if (
        path.startswith("/api/auth")
        or path.startswith("/api/admin")
        or path.startswith("/api/orders")
        or path.startswith("/api/security-lab")
    ):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, private"
        response.headers["Pragma"] = "no-cache"
    return response


@app.exception_handler(IntegrityError)
async def sqlalchemy_integrity_handler(request: Request, exc: IntegrityError):
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"detail": "Operation conflicts with an existing database record or constraint."},
    )


@app.exception_handler(SQLAlchemyError)
async def sqlalchemy_error_handler(request: Request, exc: SQLAlchemyError):
    logger.exception("Database operation failed", exc_info=exc)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "The database is temporarily unavailable."},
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
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "currency": "INR",
        "securityLabEnabled": settings.ENABLE_SECURITY_LAB,
    }
