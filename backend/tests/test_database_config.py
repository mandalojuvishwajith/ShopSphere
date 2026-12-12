import asyncio

import pytest
from pydantic import ValidationError
from sqlalchemy import Column, Float, MetaData, Table
from sqlalchemy.engine import make_url
from sqlalchemy.dialects.mysql import dialect as mysql_dialect
from sqlalchemy.dialects.postgresql import dialect as postgresql_dialect

from app.config import Settings
from app.database import _ensure_sqlite_dir, create_database_engine, normalize_database_url
from app.models.entities import Product, User
from scripts.migrate_sqlite_to_mysql import _same_row
from app import main as app_main


def test_mysql_urls_use_pymysql_and_utf8mb4():
    mysql_url = normalize_database_url("mysql://user:password@db.example:3306/shopsphere")
    parsed = make_url(mysql_url)
    assert parsed.drivername == "mysql+pymysql"
    assert parsed.query["charset"] == "utf8mb4"
    assert parsed.password == "password"

    normalized = normalize_database_url(
        "mysql+pymysql://user:password@db.example/shopsphere?charset=latin1"
    )
    assert make_url(normalized).query["charset"] == "utf8mb4"


def test_mysql_engine_uses_small_pre_ping_pool_without_connecting():
    database_engine = create_database_engine(
        "mysql://user:password@db.example:3306/shopsphere"
    )
    try:
        assert database_engine.dialect.name == "mysql"
        assert database_engine.pool.size() == 1
        assert database_engine.pool._max_overflow == 0
        assert database_engine.pool._recycle == 280
        assert database_engine.pool._pre_ping is True
    finally:
        database_engine.dispose()


def test_mysql_models_preserve_json_and_timestamp_precision():
    dialect = mysql_dialect()
    assert str(Product.__table__.c.gallery_json.type.compile(dialect=dialect)) == "JSON"
    assert str(User.__table__.c.created_at.type.compile(dialect=dialect)) == "DATETIME(6)"


def test_migration_comparison_handles_mysql_float_storage_precision():
    table = Table("float_comparison", MetaData(), Column("rating", Float))
    assert _same_row(table, {"rating": 4.8}, {"rating": 4.80000019})
    assert not _same_row(table, {"rating": 4.8}, {"rating": 4.81})


def test_production_lifespan_skips_schema_creation_and_seeding(monkeypatch):
    monkeypatch.setattr(app_main.settings, "ENVIRONMENT", "production")

    def unexpected_startup_operation(*args, **kwargs):
        pytest.fail("Production startup must not create tables or seed data.")

    monkeypatch.setattr(app_main.Base.metadata, "create_all", unexpected_startup_operation)
    monkeypatch.setattr(app_main, "seed_database", unexpected_startup_operation)

    async def run_lifespan():
        async with app_main.lifespan(app_main.app):
            pass

    asyncio.run(run_lifespan())


def test_only_file_backed_sqlite_urls_create_parent_directories(tmp_path):
    sqlite_path = tmp_path / "new" / "shopsphere.db"
    _ensure_sqlite_dir(f"sqlite:///{sqlite_path.as_posix()}")
    assert sqlite_path.parent.is_dir()

    untouched = tmp_path / "mysql-parent"
    _ensure_sqlite_dir("mysql+pymysql://user:password@db.example/shopsphere")
    assert not untouched.exists()


def test_production_settings_require_external_mysql_and_secrets(monkeypatch):
    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(ValidationError, match="DATABASE_URL"):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            JWT_SECRET_KEY="x" * 40,
            N8N_WEBHOOK_SECRET="y" * 40,
            CORS_ORIGINS="https://store.example",
        )

    with pytest.raises(ValidationError, match="MySQL"):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            DATABASE_URL="sqlite:///./database/shopsphere.db",
            JWT_SECRET_KEY="x" * 40,
            N8N_WEBHOOK_SECRET="y" * 40,
            CORS_ORIGINS="https://store.example",
        )

    with pytest.raises(ValidationError, match="external MySQL"):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            DATABASE_URL="mysql://user:password@localhost/shopsphere",
            JWT_SECRET_KEY="x" * 40,
            N8N_WEBHOOK_SECRET="y" * 40,
            CORS_ORIGINS="https://store.example",
            N8N_BASE_URL="https://n8n.example",
            ENABLE_SECURITY_LAB=False,
        )

    with pytest.raises(ValidationError, match="placeholder"):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            DATABASE_URL="mysql://user:password@db.example/shopsphere",
            JWT_SECRET_KEY="local-development-key-that-is-long-enough",
            N8N_WEBHOOK_SECRET="y" * 40,
            CORS_ORIGINS="https://store.example",
            N8N_BASE_URL="https://n8n.example",
            ENABLE_SECURITY_LAB=False,
        )

    monkeypatch.delenv("SEED_DATABASE", raising=False)
    monkeypatch.delenv("ENABLE_SECURITY_LAB", raising=False)
    config = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        DATABASE_URL="mysql://user:password@db.example/shopsphere",
        JWT_SECRET_KEY="x" * 40,
        N8N_WEBHOOK_SECRET="y" * 40,
        CORS_ORIGINS="https://store.example",
        N8N_BASE_URL="https://n8n.example",
    )
    assert config.SEED_DATABASE is False


def test_postgresql_url_engine_models_and_production_settings(monkeypatch):
    from sqlalchemy.schema import CreateTable

    monkeypatch.delenv("VERCEL", raising=False)
    monkeypatch.delenv("RENDER", raising=False)
    monkeypatch.delenv("SEED_DATABASE", raising=False)
    monkeypatch.delenv("ENABLE_SECURITY_LAB", raising=False)
    pg_url = normalize_database_url("postgres://user:password@dpg-12345-a.oregon-postgres.render.com/shopsphere")
    assert make_url(pg_url).drivername == "postgresql+psycopg"

    pg_dialect = postgresql_dialect()
    assert "TIMESTAMP" in str(User.__table__.c.created_at.type.compile(dialect=pg_dialect)).upper()
    assert str(Product.__table__.c.gallery_json.type.compile(dialect=pg_dialect)).upper() == "JSON"
    # Verify every table DDL compiles cleanly for PostgreSQL
    for table in User.metadata.sorted_tables:
        ddl = str(CreateTable(table).compile(dialect=pg_dialect))
        assert f"CREATE TABLE {table.name}" in ddl

    with pytest.raises(ValidationError, match="external PostgreSQL"):
        Settings(
            _env_file=None,
            ENVIRONMENT="production",
            DATABASE_URL="postgresql://user:password@localhost/shopsphere",
            JWT_SECRET_KEY="x" * 40,
            N8N_WEBHOOK_SECRET="y" * 40,
            CORS_ORIGINS="https://store.example",
        )

    pg_config = Settings(
        _env_file=None,
        ENVIRONMENT="production",
        DATABASE_URL="postgresql://user:password@dpg-12345-a/shopsphere",
        JWT_SECRET_KEY="x" * 40,
        N8N_WEBHOOK_SECRET="y" * 40,
        CORS_ORIGINS="https://store.example",
        N8N_BASE_URL="https://n8n.example",
        AUTOSHIELD_URL="https://autoshield.example",
    )
    assert pg_config.SEED_DATABASE is False
    assert pg_config.ENABLE_SECURITY_LAB is False

    # Verify PostgreSQL engine pool config when psycopg native libpq is available on the host OS
    try:
        import psycopg  # noqa: F401
    except ImportError:
        return
    pg_engine = create_database_engine("postgresql://user:password@dpg-12345-a/shopsphere")
    try:
        assert pg_engine.dialect.name == "postgresql"
        assert pg_engine.pool._pre_ping is True
        assert pg_engine.pool._recycle == 280
    finally:
        pg_engine.dispose()
