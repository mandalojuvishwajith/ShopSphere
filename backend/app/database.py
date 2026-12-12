from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


def normalize_database_url(url: str) -> str:
    parsed_url = make_url(url)
    if parsed_url.drivername == "mysql":
        parsed_url = parsed_url.set(drivername="mysql+pymysql")
    elif parsed_url.drivername in {"postgres", "postgresql"}:
        parsed_url = parsed_url.set(drivername="postgresql+psycopg")
    if parsed_url.drivername == "mysql+pymysql":
        parsed_url = parsed_url.update_query_dict({"charset": "utf8mb4"})
    return parsed_url.render_as_string(hide_password=False)


def _ensure_sqlite_dir(url: str) -> None:
    parsed_url = make_url(url)
    if parsed_url.get_backend_name() != "sqlite":
        return
    database_path = parsed_url.database
    if database_path and database_path != ":memory:":
        Path(database_path).parent.mkdir(parents=True, exist_ok=True)


def create_database_engine(url: str) -> Engine:
    normalized_url = normalize_database_url(url)
    backend_name = make_url(normalized_url).get_backend_name()
    _ensure_sqlite_dir(normalized_url)
    engine_options: dict[str, Any] = {"future": True}
    if backend_name == "sqlite":
        engine_options["connect_args"] = {"check_same_thread": False}
    elif backend_name == "postgresql":
        engine_options.update(
            pool_pre_ping=True,
            pool_recycle=280,
        )
    elif backend_name == "mysql":
        engine_options.update(
            pool_pre_ping=True,
            pool_recycle=280,
            pool_size=1,
            max_overflow=0,
            pool_timeout=10,
        )
    return create_engine(normalized_url, **engine_options)


DATABASE_URL = normalize_database_url(settings.DATABASE_URL or "")
engine = create_database_engine(DATABASE_URL)

if make_url(DATABASE_URL).get_backend_name() == "sqlite":

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON;")
        cursor.execute("PRAGMA journal_mode=WAL;")
        cursor.close()


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    future=True,
)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()