from app.db.base import Base
from app.db.session import engine
from sqlalchemy import text
import app.models  # noqa: F401 — import all models so SQLAlchemy registers them


def _run_migrations():
    """Add columns/tables that may not exist yet."""
    with engine.begin() as conn:
        # Add new columns to company_members if they don't exist
        col_checks = [
            ("email", "VARCHAR(255) NOT NULL DEFAULT ''"),
            ("name", "VARCHAR(255) NOT NULL DEFAULT ''"),
            ("password_hash", "VARCHAR(255)"),
            ("is_active", "BOOLEAN NOT NULL DEFAULT true"),
            ("must_change_password", "BOOLEAN NOT NULL DEFAULT false"),
            ("password_reset_token", "VARCHAR(255)"),
            ("password_reset_expires_at", "TIMESTAMP WITH TIME ZONE"),
        ]
        for col, col_type in col_checks:
            try:
                conn.execute(text(f'ALTER TABLE company_members ADD COLUMN IF NOT EXISTS {col} {col_type}'))
            except Exception:
                pass

        # Drop NOT NULL constraint on clerk_user_id so email-only members can exist
        try:
            conn.execute(text('ALTER TABLE company_members ALTER COLUMN clerk_user_id DROP NOT NULL'))
        except Exception:
            pass

        # Ensure join_requests table exists
        conn.execute(text('''
            CREATE TABLE IF NOT EXISTS join_requests (
                id VARCHAR(36) PRIMARY KEY,
                company_id VARCHAR(36) NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
                name VARCHAR(255) NOT NULL,
                email VARCHAR(255) NOT NULL,
                password_hash VARCHAR(255),
                status VARCHAR(20) NOT NULL DEFAULT 'pending',
                requested_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
                reviewed_at TIMESTAMP WITH TIME ZONE,
                reviewed_by_member_id VARCHAR(36)
            )
        '''))


def init_db() -> None:
    """Create all tables if they don't exist yet, then run migrations."""
    Base.metadata.create_all(bind=engine)
    _run_migrations()
