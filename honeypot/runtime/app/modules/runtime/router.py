from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.responses import ApiResponse, ok_response
from app.core.security import verify_console_or_soc_read
from app.db.session import get_db
from app.modules.runtime.schemas import RuntimeStatusData, ServerInfoData
from app.modules.runtime.service import get_runtime_status, get_server_info

router = APIRouter(
    prefix="/runtime",
    tags=["runtime"],
    dependencies=[Depends(verify_console_or_soc_read)],
)


@router.get("/info", response_model=ApiResponse[ServerInfoData])
def server_info(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Return persistent server identity and host environment metadata."""
    data = get_server_info(db, settings)
    return ok_response(data.model_dump())


@router.get("/status", response_model=ApiResponse[RuntimeStatusData])
def runtime_status(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Return live psutil system resource metrics and database counts."""
    data = get_runtime_status(db, settings)
    return ok_response(data.model_dump())
