from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.modules.health.schemas import HealthResponse, ReadinessResponse
from app.modules.health.service import get_liveness, get_readiness

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthResponse)
def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Basic liveness endpoint."""
    return get_liveness(settings)


@router.get("/ready", response_model=ReadinessResponse)
def readiness_check(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ReadinessResponse:
    """Readiness endpoint verifying SQLite, storage, and SOC sync state."""
    return get_readiness(db, settings)
