from app.db.base import Base
from app.db.session import engine
import app.models  # noqa: F401 — import all models so SQLAlchemy registers them


def init_db() -> None:
    """Create all tables if they don't exist yet."""
    Base.metadata.create_all(bind=engine)
