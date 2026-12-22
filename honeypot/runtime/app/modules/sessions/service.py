import json
from datetime import datetime, timezone
from typing import Optional

from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppException
from app.core.sanitization import sanitize_text, serialize_bounded_json
from app.db.models import Decoy, HoneypotSession, SyncQueueItem
from app.modules.sessions.schemas import (
    PaginatedSessionsData,
    SessionCloseIngestRequest,
    SessionCreateIngestRequest,
    SessionData,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_session_data(session: HoneypotSession) -> SessionData:
    metadata = None
    if session.metadata_json:
        try:
            metadata = json.loads(session.metadata_json)
        except json.JSONDecodeError:
            metadata = None
    return SessionData(
        session_id=session.session_id,
        decoy_id=session.decoy_id,
        service_type=session.service_type,
        source_ip=session.source_ip,
        source_port=session.source_port,
        source_kind=session.source_kind,
        responder_mode_used=session.responder_mode_used,
        status=session.status,
        event_count=session.event_count,
        started_at=session.started_at,
        ended_at=session.ended_at,
        last_activity_at=session.last_activity_at,
        metadata=metadata,
    )


def _ensure_decoy_exists(
    db: Session,
    decoy_id: str,
    service_type: str,
) -> Decoy:
    """Ensure a Decoy record exists for FK integrity when standalone decoys report in."""
    decoy = db.execute(select(Decoy).where(Decoy.decoy_id == decoy_id)).scalar_one_or_none()
    if decoy is not None:
        return decoy

    default_ports = {"ssh": 2222, "http": 8080, "database": 3306}
    decoy = Decoy(
        decoy_id=decoy_id,
        service_type=service_type,
        status="running",
        container_name=f"external-{decoy_id}",
        image=f"ah-honeypot-{service_type}:latest",
        bind_host="0.0.0.0",
        container_port=default_ports.get(service_type, 8080),
        bind_port=default_ports.get(service_type, 8080),
        responder_mode="rule_based",
        network_mode="isolated",
    )
    db.add(decoy)
    db.flush()
    return decoy


def ingest_session_start(
    db: Session,
    payload: SessionCreateIngestRequest,
    settings: Settings,
) -> tuple[SessionData, bool]:
    """Create a session idempotently and enqueue transactional outbox sync."""
    existing = db.execute(
        select(HoneypotSession).where(HoneypotSession.session_id == payload.sessionId)
    ).scalar_one_or_none()
    if existing is not None:
        return _to_session_data(existing), True

    _ensure_decoy_exists(db, payload.decoyId, payload.serviceType)
    started_at = payload.startedAt or utc_now()
    metadata_json = (
        serialize_bounded_json(
            payload.metadata,
            max_bytes=settings.event_max_payload_bytes,
            max_chars=settings.event_max_field_chars,
        )
        if payload.metadata is not None
        else None
    )

    session_row = HoneypotSession(
        session_id=sanitize_text(payload.sessionId, 128),
        decoy_id=sanitize_text(payload.decoyId, 128),
        service_type=sanitize_text(payload.serviceType, 32),
        source_ip=sanitize_text(payload.sourceIp, 64),
        source_port=payload.sourcePort,
        source_kind=sanitize_text(payload.sourceKind, 32),
        responder_mode_used=sanitize_text(payload.responderModeUsed, 64),
        status="active",
        event_count=0,
        started_at=started_at,
        last_activity_at=started_at,
        metadata_json=metadata_json,
    )
    db.add(session_row)
    db.flush()

    outbox = SyncQueueItem(
        entity_type="session",
        entity_id=session_row.session_id,
        operation="upsert",
        payload_json=serialize_bounded_json(
            {
                "session_id": session_row.session_id,
                "decoy_id": session_row.decoy_id,
                "service_type": session_row.service_type,
                "source_ip": session_row.source_ip,
                "source_kind": session_row.source_kind,
                "status": session_row.status,
                "started_at": session_row.started_at.isoformat(),
            },
            max_bytes=settings.event_max_payload_bytes,
            max_chars=settings.event_max_field_chars,
        ),
        status="pending",
    )
    db.add(outbox)
    db.commit()
    db.refresh(session_row)
    return _to_session_data(session_row), False


def ingest_session_close(
    db: Session,
    session_id: str,
    payload: SessionCloseIngestRequest,
    settings: Settings,
) -> tuple[SessionData, bool]:
    """Close a session idempotently and enqueue transactional outbox sync."""
    session_row = db.execute(
        select(HoneypotSession).where(HoneypotSession.session_id == session_id)
    ).scalar_one_or_none()
    if session_row is None:
        raise AppException(
            code="SESSION_NOT_FOUND",
            message=f"Session '{session_id}' not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    if session_row.ended_at is not None and session_row.status == payload.status:
        return _to_session_data(session_row), True

    ended_at = payload.endedAt or utc_now()
    session_row.status = sanitize_text(payload.status, 32)
    session_row.ended_at = ended_at
    session_row.last_activity_at = ended_at

    outbox = SyncQueueItem(
        entity_type="session",
        entity_id=session_row.session_id,
        operation="close",
        payload_json=serialize_bounded_json(
            {
                "session_id": session_row.session_id,
                "status": session_row.status,
                "ended_at": ended_at.isoformat(),
                "event_count": session_row.event_count,
            },
            max_bytes=settings.event_max_payload_bytes,
            max_chars=settings.event_max_field_chars,
        ),
        status="pending",
    )
    db.add(outbox)
    db.commit()
    db.refresh(session_row)
    return _to_session_data(session_row), False


def list_sessions(
    db: Session,
    decoy_id: Optional[str] = None,
    service_type: Optional[str] = None,
    source_ip: Optional[str] = None,
    session_status: Optional[str] = None,
    source_kind: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> PaginatedSessionsData:
    """List captured sessions with filtering and pagination."""
    stmt = select(HoneypotSession)
    count_stmt = select(func.count()).select_from(HoneypotSession)

    filters = []
    if decoy_id:
        filters.append(HoneypotSession.decoy_id == decoy_id)
    if service_type:
        filters.append(HoneypotSession.service_type == service_type)
    if source_ip:
        filters.append(HoneypotSession.source_ip == source_ip)
    if session_status:
        filters.append(HoneypotSession.status == session_status)
    if source_kind:
        filters.append(HoneypotSession.source_kind == source_kind)

    for cond in filters:
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(HoneypotSession.started_at.desc()).offset(offset).limit(limit)
    ).all()

    return PaginatedSessionsData(
        items=[_to_session_data(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def get_session(db: Session, session_id: str) -> SessionData:
    row = db.execute(
        select(HoneypotSession).where(HoneypotSession.session_id == session_id)
    ).scalar_one_or_none()
    if row is None:
        raise AppException(
            code="SESSION_NOT_FOUND",
            message=f"Session '{session_id}' not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return _to_session_data(row)
