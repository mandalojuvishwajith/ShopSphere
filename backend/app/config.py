import os
import secrets
from ipaddress import ip_address
from pathlib import Path
from typing import List, Optional
from urllib.parse import urlsplit

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT_DIR / "database" / "shopsphere.db"
PLACEHOLDER_SECRET_MARKERS = (
    "change",
    "development",
    "local-only",
    "example",
    "placeholder",
    "your-",
)


def _is_local_host(hostname: str) -> bool:
    normalized = hostname.rstrip(".").lower()
    if normalized == "localhost" or normalized.endswith(".localhost"):
        return True
    try:
        address = ip_address(normalized)
    except ValueError:
        return False
    return address.is_loopback or address.is_unspecified


def _is_cloud_or_prod_env() -> bool:
    return (
        os.getenv("VERCEL") == "1"
        or os.getenv("RENDER", "").lower() == "true"
        or os.getenv("ENVIRONMENT", "").strip().lower() == "production"
    )


def _default_environment() -> str:
    return "production" if (os.getenv("VERCEL") == "1" or os.getenv("RENDER", "").lower() == "true") else "development"


def _default_n8n_base_url() -> str:
    return "" if _is_cloud_or_prod_env() else "http://127.0.0.1:5678"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=None if _is_cloud_or_prod_env() else str(ROOT_DIR / "backend" / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
        hide_input_in_errors=True,
    )

    APP_NAME: str = "ShopSphere India API"
    ENVIRONMENT: str = Field(default_factory=_default_environment)
    DATABASE_URL: Optional[str] = None

    JWT_SECRET_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 720

    ADMIN_EMAIL: str = ""
    ADMIN_PASSWORD: str = ""
    ADMIN_NAME: str = "ShopSphere Administrator"
    ADMIN_PHONE: str = "+919800000000"
    DEMO_CUSTOMER_EMAIL: str = ""
    DEMO_CUSTOMER_PASSWORD: str = ""
    SEED_DATABASE: Optional[bool] = None

    CORS_ORIGINS: str = (
        "http://localhost:5173,"
        "http://127.0.0.1:5173,"
        "http://localhost:4173,"
        "http://127.0.0.1:4173"
    )

    N8N_BASE_URL: str = Field(default_factory=_default_n8n_base_url)
    N8N_API_KEY: str = ""
    N8N_WEBHOOK_SECRET: str = ""

    GEMINI_API_KEY: str = ""

    ENABLE_SECURITY_LAB: bool = False
    LAB_VULNERABLE_SECRET: str = ""
    LAB_SECURED_HMAC_SECRET: str = Field(default_factory=lambda: secrets.token_urlsafe(32))

    AUTOSHIELD_URL: str = ""
    AUTOSHIELD_WEBHOOK_SECRET: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [
            origin.strip()
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]

    @model_validator(mode="after")
    def validate_runtime_configuration(self):
        environment = self.ENVIRONMENT.strip().lower()
        if environment not in {"development", "test", "production"}:
            raise ValueError("ENVIRONMENT must be development, test, or production.")
        if os.getenv("VERCEL") == "1" and environment != "production":
            raise ValueError("Vercel deployments must set ENVIRONMENT=production.")

        if self.SEED_DATABASE is None:
            self.SEED_DATABASE = environment != "production"

        if not self.JWT_SECRET_KEY:
            if environment == "production":
                raise ValueError("Production requires JWT_SECRET_KEY.")
            self.JWT_SECRET_KEY = secrets.token_urlsafe(32)

        if self.JWT_ALGORITHM != "HS256":
            raise ValueError("JWT_ALGORITHM must be HS256.")

        database_scheme = urlsplit(self.DATABASE_URL or "").scheme.lower()
        if environment == "production":
            if not self.DATABASE_URL:
                raise ValueError("Production requires DATABASE_URL for persistent PostgreSQL or MySQL.")
            if database_scheme not in {
                "postgresql",
                "postgresql+psycopg",
                "postgres",
                "mysql",
                "mysql+pymysql",
            }:
                raise ValueError(
                    "Production DATABASE_URL must use PostgreSQL or MySQL (never SQLite)."
                )
            database_url = urlsplit(self.DATABASE_URL)
            if (
                not database_url.hostname
                or _is_local_host(database_url.hostname)
                or not database_url.path.strip("/")
            ):
                db_label = "MySQL" if database_scheme.startswith("mysql") else "PostgreSQL"
                raise ValueError(f"Production DATABASE_URL must identify an external {db_label} host and database.")
            if len(self.JWT_SECRET_KEY) < 32:
                raise ValueError("Production JWT_SECRET_KEY must contain at least 32 characters.")
            if any(marker in self.JWT_SECRET_KEY.lower() for marker in PLACEHOLDER_SECRET_MARKERS):
                raise ValueError("Production JWT_SECRET_KEY must not be a development placeholder.")
            if len(self.N8N_WEBHOOK_SECRET) < 32:
                raise ValueError("Production requires a N8N_WEBHOOK_SECRET of at least 32 characters.")
            if any(marker in self.N8N_WEBHOOK_SECRET.lower() for marker in PLACEHOLDER_SECRET_MARKERS):
                raise ValueError("Production N8N_WEBHOOK_SECRET must not be a development placeholder.")
            if not self.cors_origin_list:
                raise ValueError("Production requires one or more CORS_ORIGINS.")
            for origin in self.cors_origin_list:
                parsed_origin = urlsplit(origin)
                if (
                    parsed_origin.scheme != "https"
                    or not parsed_origin.netloc
                    or parsed_origin.path
                    or parsed_origin.query
                    or parsed_origin.fragment
                    or "*" in parsed_origin.netloc
                ):
                    raise ValueError("Production CORS_ORIGINS must be HTTPS origins without paths.")
            if self.ENABLE_SECURITY_LAB:
                raise ValueError("ENABLE_SECURITY_LAB must be false in production.")
            if self.N8N_BASE_URL.strip():
                n8n_url = urlsplit(self.N8N_BASE_URL)
                if (
                    n8n_url.scheme != "https"
                    or not n8n_url.hostname
                    or _is_local_host(n8n_url.hostname)
                    or n8n_url.username
                    or n8n_url.password
                    or n8n_url.query
                    or n8n_url.fragment
                ):
                    raise ValueError("Production N8N_BASE_URL must be an HTTPS URL without embedded credentials.")
            if self.AUTOSHIELD_URL.strip():
                as_url = urlsplit(self.AUTOSHIELD_URL)
                if (
                    as_url.scheme != "https"
                    or not as_url.hostname
                    or _is_local_host(as_url.hostname)
                    or as_url.username
                    or as_url.password
                    or as_url.query
                    or as_url.fragment
                ):
                    raise ValueError("Production AUTOSHIELD_URL must be an HTTPS URL without embedded credentials.")
        elif not self.DATABASE_URL:
            self.DATABASE_URL = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"

        if environment == "production" and self.SEED_DATABASE and self.ADMIN_PASSWORD:
            if len(self.ADMIN_PASSWORD.encode("utf-8")) > 72:
                raise ValueError("ADMIN_PASSWORD must not exceed 72 UTF-8 bytes.")

        return self


settings = Settings()
