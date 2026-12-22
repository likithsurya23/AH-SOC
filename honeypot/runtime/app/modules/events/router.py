import hmac
from typing import Optional

from fastapi import APIRouter, Depends, Header, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.responses import ApiResponse, ok_response
from app.core.security import (
    verify_console_or_soc_read,
    verify_internal_token,
    verify_soc_service_auth,
    verify_ws_ticket,
)
from app.db.session import get_db
from app.modules.events.schemas import (
    EventIngestRequest,
    InteractionStatsData,
    PaginatedEventsData,
)
from app.modules.events.service import (
    get_interaction_stats,
    ingest_event,
    list_events,
    prune_expired_events,
)
from app.realtime.manager import ws_manager

internal_events_router = APIRouter(
    prefix="/internal/sessions",
    tags=["internal-ingestion"],
    dependencies=[Depends(verify_internal_token)],
)

events_router = APIRouter(
    prefix="/events",
    tags=["events"],
)

ws_events_router = APIRouter(tags=["realtime"])


@internal_events_router.post(
    "/{session_id}/events",
    response_model=ApiResponse[dict],
    status_code=status.HTTP_201_CREATED,
)
async def ingest_session_event(
    session_id: str,
    payload: EventIngestRequest,
    x_decoy_id: Optional[str] = Header(default=None, alias="x-decoy-id"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Ingest a protocol event, persist to SQLite + outbox, then stream via WebSocket."""
    event_data, duplicate = ingest_event(db, session_id, x_decoy_id, payload, settings)
    if not duplicate:
        await ws_manager.broadcast_json(
            {
                "type": "interaction.event",
                "data": event_data.model_dump(mode="json"),
            }
        )
        await ws_manager.broadcast_json(
            {
                "type": "interaction.stage",
                "data": {
                    "session_id": session_id,
                    "stage": "response_sent",
                    "event_id": event_data.event_id,
                    "latency_ms": event_data.latency_ms,
                    "timestamp": event_data.timestamp.isoformat(),
                },
            }
        )
    return ok_response({"event": event_data.model_dump(), "duplicate": duplicate})


@events_router.get(
    "",
    response_model=ApiResponse[PaginatedEventsData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def query_events(
    session_id: Optional[str] = None,
    decoy_id: Optional[str] = None,
    service_type: Optional[str] = None,
    protocol: Optional[str] = None,
    event_type: Optional[str] = None,
    source_ip: Optional[str] = None,
    fallback_triggered: Optional[bool] = None,
    contradiction_detected: Optional[bool] = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> dict:
    """Query persisted interaction events with filtering and pagination."""
    data = list_events(
        db=db,
        session_id=session_id,
        decoy_id=decoy_id,
        service_type=service_type,
        protocol=protocol,
        event_type=event_type,
        source_ip=source_ip,
        fallback_triggered=fallback_triggered,
        contradiction_detected=contradiction_detected,
        limit=limit,
        offset=offset,
    )
    return ok_response(data.model_dump())


@events_router.get(
    "/stats",
    response_model=ApiResponse[InteractionStatsData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def event_statistics(db: Session = Depends(get_db)) -> dict:
    """Return aggregated interaction statistics from captured sessions and events."""
    data = get_interaction_stats(db)
    return ok_response(data.model_dump())


@events_router.post(
    "/retention/prune",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
def prune_retention(
    retention_days: Optional[int] = Query(default=None, ge=1, le=3650),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Prune expired events and closed sessions beyond retention policy."""
    days = retention_days or settings.event_retention_days
    result = prune_expired_events(db, days)
    return ok_response({**result, "retention_days": days})


@ws_events_router.websocket("/ws/events")
async def stream_events_ws(
    websocket: WebSocket,
    ticket: Optional[str] = Query(default=None),
    token: Optional[str] = Query(default=None),
    settings: Settings = Depends(get_settings),
) -> None:
    """Authenticated WebSocket stream accepting ephemeral WS tickets or SOC API key headers."""
    header_token = websocket.headers.get("x-soc-api-key")
    ticket_ok = verify_ws_ticket(ticket, settings)
    key_ok = bool(
        settings.soc_api_key
        and (token or header_token)
        and hmac.compare_digest(token or header_token or "", settings.soc_api_key)
    )
    if not ticket_ok and not key_ok:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await ws_manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
