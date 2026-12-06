from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import declarative_base, sessionmaker

from .config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
engine = create_engine(settings.database_url, connect_args=connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Columns added after the initial schema shipped. Production (Neon Postgres)
# is persistent, so create_all alone will never add them to existing tables.
# Each entry: (table, column, DDL type/default clause valid on both
# PostgreSQL and SQLite).
_ADDED_COLUMNS = [
    ("products", "status", "VARCHAR(20) NOT NULL DEFAULT 'approved'"),
    ("products", "created_by_user_id", "INTEGER"),
    ("users", "org_role", "VARCHAR(20) NOT NULL DEFAULT 'owner'"),
    # Stock board generalized beyond medicines (2026-12-06).
    ("stock_posts", "category", "VARCHAR(20) NOT NULL DEFAULT 'medicine'"),
    # Batch manufacturing date alongside expiry (2026-12-06).
    ("inventory", "manufacturing_date", "DATE"),
]


def ensure_schema():
    """Idempotently add post-launch columns to existing tables.

    Safe to run on every startup: missing columns are added, existing ones
    are skipped. Never raises — a failure here must not crash the app.
    """
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        with engine.begin() as conn:
            for table, column, ddl in _ADDED_COLUMNS:
                if table not in tables:
                    continue
                existing = {c["name"] for c in inspector.get_columns(table)}
                if column not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
    except Exception:
        pass
