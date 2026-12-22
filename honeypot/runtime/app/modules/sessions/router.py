from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.responses import ApiResponse, ok_response
from app.core.security import verify_console_or_soc_read, verify_internal_token
from app.db.session import get_db
from app.modules.sessions.schemas import (
    PaginatedSessionsData,
    SessionCloseIngestRequest,
    SessionCreateIngestRequest,
    SessionData,
)
from app.modules.sessions.service import (
    get_session,
    ingest_session_close,
    ingest_session_start,
    list_sessions,
)

internal_sessions_router = APIRouter(
    prefix="/internal/sessions",
    tags=["internal-ingestion"],
    dependencies=[Depends(verify_internal_token)],
)

sessions_router = APIRouter(
    prefix="/sessions",
    tags=["sessions"],
    dependencies=[Depends(verify_console_or_soc_read)],
)


@internal_sessions_router.post(
    "",
    response_model=ApiResponse[dict],
    status_code=status.HTTP_201_CREATED,
)
def create_internal_session(
    payload: SessionCreateIngestRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Ingest a new decoy session idempotently."""
    data, duplicate = ingest_session_start(db, payload, settings)
    return ok_response({"session": data.model_dump(), "duplicate": duplicate})


@internal_sessions_router.post("/{session_id}/close", response_model=ApiResponse[dict])
def close_internal_session(
    session_id: str,
    payload: SessionCloseIngestRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Close an active decoy session idempotently."""
    data, duplicate = ingest_session_close(db, session_id, payload, settings)
    return ok_response({"session": data.model_dump(), "duplicate": duplicate})


@sessions_router.get("", response_model=ApiResponse[PaginatedSessionsData])
def query_sessions(
    decoy_id: Optional[str] = None,
    service_type: Optional[str] = None,
    source_ip: Optional[str] = None,
    status_filter: Optional[str] = Query(default=None, alias="status"),
    source_kind: Optional[str] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict:
    """List captured sessions with filtering and pagination."""
    data = list_sessions(
        db=db,
        decoy_id=decoy_id,
        service_type=service_type,
        source_ip=source_ip,
        session_status=status_filter,
        source_kind=source_kind,
        limit=limit,
        offset=offset,
    )
    return ok_response(data.model_dump())


@sessions_router.get("/{session_id}", response_model=ApiResponse[SessionData])
def get_session_detail(session_id: str, db: Session = Depends(get_db)) -> dict:
    """Get metadata for a single captured session."""
    data = get_session(db, session_id)
    return ok_response(data.model_dump())
