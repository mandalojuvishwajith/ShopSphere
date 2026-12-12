import argparse
from collections.abc import Mapping, Sequence
from math import isclose
from pathlib import Path
from typing import Any

from sqlalchemy import DateTime, Float, Integer, and_, create_engine, func, inspect, insert, select, text
from sqlalchemy.engine import Connection, URL, make_url
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.schema import Table

from app.database import Base, DATABASE_URL, engine as target_engine
from app.models import entities  # noqa: F401


def _read_counts(connection: Connection, tables: Sequence[Table]) -> dict[str, int]:
    return {
        table.name: connection.execute(
            select(func.count()).select_from(table)
        ).scalar_one()
        for table in tables
    }


def _same_row(
    table: Table,
    source_row: Mapping[str, Any],
    target_row: Mapping[str, Any],
) -> bool:
    for column in table.columns:
        source_value = source_row[column.name]
        target_value = target_row[column.name]
        if isinstance(column.type, Float) and source_value is not None and target_value is not None:
            if not isclose(float(source_value), float(target_value), rel_tol=1e-6, abs_tol=1e-6):
                return False
        elif isinstance(column.type, DateTime) and source_value is not None and target_value is not None:
            src_naive = getattr(source_value, "replace", lambda **_: source_value)(tzinfo=None)
            tgt_naive = getattr(target_value, "replace", lambda **_: target_value)(tzinfo=None)
            if src_naive != tgt_naive:
                return False
        elif source_value != target_value:
            return False
    return True


def _sync_postgres_sequences(target_connection: Connection, tables: Sequence[Table]) -> None:
    """Advance PostgreSQL SERIAL/IDENTITY sequences after explicit primary-key inserts."""
    for table in tables:
        pk_cols = list(table.primary_key.columns)
        if len(pk_cols) != 1:
            continue
        pk_col = pk_cols[0]
        if not isinstance(pk_col.type, Integer):
            continue
        seq_name = target_connection.execute(
            text("SELECT pg_get_serial_sequence(:tbl, :col)"),
            {"tbl": table.name, "col": pk_col.name},
        ).scalar_one_or_none()
        if not seq_name:
            continue
        max_id = target_connection.execute(
            select(func.max(pk_col))
        ).scalar_one_or_none()
        if max_id is None:
            target_connection.execute(
                text("SELECT setval(:seq, 1, false)"),
                {"seq": seq_name},
            )
        else:
            target_connection.execute(
                text("SELECT setval(:seq, :val, true)"),
                {"seq": seq_name, "val": int(max_id)},
            )


def migrate(source_path: Path, verify_only: bool = False) -> None:
    source_path = source_path.expanduser().resolve()
    if not source_path.is_file():
        raise FileNotFoundError(f"SQLite source database does not exist: {source_path}")
    if make_url(DATABASE_URL).get_backend_name() != "postgresql":
        raise ValueError("DATABASE_URL must point to a PostgreSQL database for this migration.")

    source_engine = create_engine(
        URL.create(
            "sqlite",
            database=f"file:{source_path.as_posix()}",
            query={"mode": "ro", "uri": "true"},
        )
    )
    tables = Base.metadata.sorted_tables
    expected_names = {table.name for table in tables}

    try:
        with source_engine.connect() as source_connection:
            source_names = set(inspect(source_connection).get_table_names())
            missing_source = expected_names - source_names
            unexpected_source = source_names - expected_names
            if missing_source or unexpected_source:
                raise ValueError(
                    "SQLite schema does not match the application models. "
                    f"Missing tables: {sorted(missing_source)}; "
                    f"unmodeled tables: {sorted(unexpected_source)}."
                )
            fk_errors = source_connection.exec_driver_sql("PRAGMA foreign_key_check").all()
            if fk_errors:
                raise ValueError(
                    f"SQLite source has {len(fk_errors)} foreign-key violation(s); "
                    "resolve them before migration."
                )
            source_counts = _read_counts(source_connection, tables)

            if verify_only:
                with target_engine.connect() as target_connection:
                    target_names = set(inspect(target_connection).get_table_names())
                    missing_target = expected_names - target_names
                    if missing_target:
                        raise ValueError(f"PostgreSQL database is missing tables: {sorted(missing_target)}.")
                    target_counts = _read_counts(target_connection, tables)
                _report_counts(source_counts, target_counts)
                if source_counts != target_counts:
                    raise ValueError("Source and PostgreSQL row counts do not match.")
                return

            target_names = set(inspect(target_engine).get_table_names())
            missing_target = expected_names - target_names
            if missing_target:
                raise ValueError(
                    "PostgreSQL schema is missing tables. Run `python -m alembic upgrade head` first: "
                    f"{sorted(missing_target)}."
                )

            source_inspector = inspect(source_engine)
            target_columns = {
                table.name: {
                    column["name"]: column["type"]
                    for column in inspect(target_engine).get_columns(table.name)
                }
                for table in tables
            }
            for table in tables:
                expected_columns = set(table.columns.keys())
                source_columns = {
                    column["name"]
                    for column in source_inspector.get_columns(table.name)
                }
                if source_columns != expected_columns:
                    raise ValueError(f"SQLite columns do not match the model for table {table.name}.")
                if not expected_columns.issubset(target_columns[table.name]):
                    raise ValueError(f"PostgreSQL table {table.name} has an incompatible schema.")

            inserted = {table.name: 0 for table in tables}
            skipped = {table.name: 0 for table in tables}
            with target_engine.begin() as target_connection:
                for table in tables:
                    primary_key = list(table.primary_key.columns)
                    if not primary_key:
                        raise ValueError(f"Table {table.name} has no primary key and cannot be migrated safely.")

                    source_rows = source_connection.execute(select(table)).mappings()
                    while batch := source_rows.fetchmany(500):
                        to_insert = []
                        for row in batch:
                            key_predicates = [
                                column == row[column.name]
                                for column in primary_key
                            ]
                            existing = target_connection.execute(
                                select(table).where(and_(*key_predicates))
                            ).mappings().one_or_none()
                            if existing is None:
                                to_insert.append(dict(row))
                            elif _same_row(table, row, existing):
                                skipped[table.name] += 1
                            else:
                                raise ValueError(
                                    f"Conflicting target row for {table.name} primary key "
                                    f"{tuple(row[column.name] for column in primary_key)}."
                                )
                        if to_insert:
                            target_connection.execute(insert(table), to_insert)
                            inserted[table.name] += len(to_insert)

                _sync_postgres_sequences(target_connection, tables)
                target_counts = _read_counts(target_connection, tables)

            _report_counts(source_counts, target_counts)
            print(f"Inserted rows: {sum(inserted.values())}; identical existing rows skipped: {sum(skipped.values())}.")
            if any(target_counts[name] < source_counts[name] for name in expected_names):
                raise ValueError("Post-migration row counts are lower than the SQLite source.")
    except SQLAlchemyError as exc:
        raise RuntimeError(
            "PostgreSQL migration failed. Verify DATABASE_URL, PostgreSQL availability, privileges, "
            "and Alembic migrations."
        ) from exc
    finally:
        source_engine.dispose()


def _report_counts(
    source_counts: dict[str, int],
    target_counts: dict[str, int],
) -> None:
    print("table | sqlite rows | postgres rows")
    for table_name in sorted(source_counts):
        target_count = target_counts.get(table_name, 0)
        print(f"{table_name} | {source_counts[table_name]} | {target_count}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Copy existing ShopSphere SQLite data to PostgreSQL without overwriting target rows."
    )
    parser.add_argument("sqlite_path", type=Path, help="Path to the existing SQLite database file.")
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Compare source and PostgreSQL row counts without modifying either database.",
    )
    args = parser.parse_args()
    migrate(args.sqlite_path, verify_only=args.verify_only)


if __name__ == "__main__":
    main()
