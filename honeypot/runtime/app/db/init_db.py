from app.core.config import get_settings
from app.db import models  # noqa: F401
from app.db.session import Base, engine


def init_db() -> None:
    """Ensure local storage directories and SQLite schema exist."""
    settings = get_settings()
    for subdir in ("data", "models", "logs", "results"):
        (settings.storage_dir / subdir).mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
