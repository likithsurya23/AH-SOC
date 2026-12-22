from typing import Optional

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import ServerConfig
from app.modules.health.schemas import HealthResponse, ReadinessResponse


def get_liveness(settings: Settings) -> HealthResponse:
    """Return basic liveness status."""
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
    )


def get_readiness(db: Session, settings: Settings) -> ReadinessResponse:
    """Verify SQLite persistence, server identity, storage directories, and SOC sync state."""
    db_status = "connected"
    server_id: Optional[str] = None
    try:
        db.execute(text("SELECT 1"))
        identity = db.execute(select(ServerConfig).limit(1)).scalar_one_or_none()
        server_id = identity.server_id if identity else None
    except Exception:
        db_status = "error"

    storage_ready = all(
        (settings.storage_dir / subdir).is_dir()
        for subdir in ("data", "models", "logs", "results")
    )
    storage_status = "ready" if storage_ready else "missing"

    if settings.soc_sync_enabled and settings.soc_backend_url:
        soc_status = "configured"
    elif settings.soc_sync_enabled:
        soc_status = "misconfigured"
    else:
        soc_status = "standalone"

    overall = (
        "ready"
        if db_status == "connected" and storage_status == "ready" and server_id is not None
        else "degraded"
    )

    return ReadinessResponse(
        status=overall,
        service=settings.app_name,
        version=settings.app_version,
        server_id=server_id,
        database=db_status,
        storage=storage_status,
        soc_sync=soc_status,
    )
