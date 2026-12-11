from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = ROOT_DIR / "database" / "shopsphere.db"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / "backend" / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ShopSphere India API"
    ENVIRONMENT: str = "development"
    DATABASE_URL: str = f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"
    JWT_SECRET_KEY: str = "shopsphere-dev-jwt-secret-change-in-production-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 720
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
    )

    N8N_BASE_URL: str = "http://127.0.0.1:5678"
    N8N_API_KEY: str = ""
    N8N_WEBHOOK_SECRET: str = "shopsphere-n8n-hmac-secret-2026"

    GEMINI_API_KEY: str = ""

    ENABLE_SECURITY_LAB: bool = True
    LAB_VULNERABLE_SECRET: str = "weak-lab-only-secret"
    LAB_SECURED_HMAC_SECRET: str = "autoshield-strong-hmac-key-2026"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


settings = Settings()
