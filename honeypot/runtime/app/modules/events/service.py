import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppException
from app.core.sanitization import sanitize_text, serialize_bounded_json
from app.db.models import HoneypotEvent, HoneypotSession, SyncQueueItem
from app.modules.events.schemas import (
    EventData,
    EventIngestRequest,
    InteractionStatsData,
    PaginatedEventsData,
)


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_event_data(row: HoneypotEvent) -> EventData:
    payload = None
    if row.payload_json:
        try:
            payload = json.loads(row.payload_json)
        except json.JSONDecodeError:
            payload = None
    return EventData(
        event_id=row.event_id,
        session_id=row.session_id,
        decoy_id=row.decoy_id,
        sequence_number=row.sequence_number,
        event_type=row.event_type,
        source_ip=row.source_ip,
        source_kind=row.source_kind,
        responder_mode=row.responder_mode,
        model_name=row.model_name,
        model_revision=row.model_revision,
        validation_checked=row.validation_checked,
        validation_valid=row.validation_valid,
        validation_status=row.validation_status,
        contradiction_detected=row.contradiction_detected,
        fallback_triggered=row.fallback_triggered,
        fallback_mode=row.fallback_mode,
        command=row.command,
        response_text=row.response_text,
        payload=payload,
        latency_ms=row.latency_ms,
        timestamp=row.timestamp,
    )


def _extract_command_summary(payload: EventIngestRequest, max_chars: int) -> Optional[str]:
    if payload.ssh and payload.ssh.get("command"):
        return sanitize_text(str(payload.ssh["command"]), max_chars=max_chars)
    if payload.http:
        method = str(payload.http.get("method", "GET"))
        path = str(payload.http.get("path", "/"))
        return sanitize_text(f"{method} {path}", max_chars=max_chars)
    if payload.database and payload.database.get("query"):
        return sanitize_text(str(payload.database["query"]), max_chars=max_chars)
    return None


def ingest_event(
    db: Session,
    session_id: str,
    decoy_id_header: Optional[str],
    payload: EventIngestRequest,
    settings: Settings,
) -> tuple[EventData, bool]:
    """
    Persist a normalized interaction event with redaction, size limits,
    duplicate prevention, and transactional outbox queuing.
    """
    existing = db.execute(
        select(HoneypotEvent).where(HoneypotEvent.event_id == payload.eventId)
    ).scalar_one_or_none()
    if existing is not None:
        return _to_event_data(existing), True

    session_row = db.execute(
        select(HoneypotSession).where(HoneypotSession.session_id == session_id)
    ).scalar_one_or_none()
    if session_row is None:
        raise AppException(
            code="SESSION_NOT_FOUND",
            message=f"Session '{session_id}' does not exist; create session before ingesting events",
            status_code=status.HTTP_404_NOT_FOUND,
        )

    event_ts = payload.timestamp or utc_now()
    seq = payload.sequenceNumber if payload.sequenceNumber > 0 else session_row.event_count + 1
    command_summary = _extract_command_summary(payload, settings.event_max_field_chars)
    raw_response = payload.finalResponse or payload.generatedResponse
    response_text = (
        sanitize_text(raw_response, max_chars=settings.event_max_field_chars)
        if raw_response is not None
        else None
    )

    protocol_details: Dict[str, Any] = {
        "validation": payload.validation.model_dump(),
        "fallback": payload.fallback.model_dump(),
    }
    if payload.ssh is not None:
        protocol_details["ssh"] = payload.ssh
    if payload.http is not None:
        protocol_details["http"] = payload.http
    if payload.database is not None:
        protocol_details["database"] = payload.database
    if payload.generatedResponse is not None:
        protocol_details["generatedResponse"] = payload.generatedResponse
    if payload.expectedOutcome is not None:
        protocol_details["expectedOutcome"] = payload.expectedOutcome

    bounded_payload = serialize_bounded_json(
        protocol_details,
        max_bytes=settings.event_max_payload_bytes,
        max_chars=settings.event_max_field_chars,
    )

    decoy_id = sanitize_text(decoy_id_header or session_row.decoy_id, 128)
    event_row = HoneypotEvent(
        event_id=sanitize_text(payload.eventId, 128),
        session_id=session_row.session_id,
        decoy_id=decoy_id,
        sequence_number=seq,
        event_type=sanitize_text(payload.serviceType, 64),
        source_ip=sanitize_text(payload.sourceIp, 64),
        source_kind=sanitize_text(payload.sourceKind, 32),
        responder_mode=sanitize_text(payload.responderMode, 64),
        model_name=sanitize_text(payload.modelName, 128) if payload.modelName else None,
        model_revision=sanitize_text(payload.modelRevision, 64) if payload.modelRevision else None,
        validation_checked=payload.validation.checked,
        validation_valid=payload.validation.valid,
        validation_status=sanitize_text(payload.validation.status, 32),
        contradiction_detected=payload.validation.contradictionDetected,
        fallback_triggered=payload.fallback.triggered,
        fallback_mode=sanitize_text(payload.fallback.fallbackMode, 64)
        if payload.fallback.fallbackMode
        else None,
        command=command_summary,
        response_text=response_text,
        payload_json=bounded_payload,
        latency_ms=payload.latencyMs,
        timestamp=event_ts,
    )
    db.add(event_row)

    session_row.event_count += 1
    session_row.last_activity_at = event_ts

    outbox = SyncQueueItem(
        entity_type="event",
        entity_id=event_row.event_id,
        operation="insert",
        payload_json=serialize_bounded_json(
            {
                "event_id": event_row.event_id,
                "session_id": event_row.session_id,
                "decoy_id": event_row.decoy_id,
                "sequence_number": event_row.sequence_number,
                "event_type": event_row.event_type,
                "service_type": payload.serviceType,
                "source_kind": event_row.source_kind,
                "source_ip": event_row.source_ip,
                "command": event_row.command,
                "working_directory": (payload.ssh or {}).get("workingDirectory", "/root")
                if isinstance(payload.ssh, dict)
                else "/root",
                "exit_code": (payload.ssh or {}).get("exitCode", 0)
                if isinstance(payload.ssh, dict)
                else 0,
                "http_method": (payload.http or {}).get("method")
                if isinstance(payload.http, dict)
                else None,
                "http_path": (payload.http or {}).get("path")
                if isinstance(payload.http, dict)
                else None,
                "http_status_code": (payload.http or {}).get("statusCode")
                if isinstance(payload.http, dict)
                else None,
                "responder_mode": event_row.responder_mode,
                "model_name": event_row.model_name,
                "model_revision": event_row.model_revision,
                "generated_response": payload.generatedResponse or response_text,
                "final_response": response_text,
                "validation_checked": event_row.validation_checked,
                "validation_valid": event_row.validation_valid,
                "validation_status": event_row.validation_status,
                "validation_failure_reason": payload.validation.failureReason,
                "contradiction_detected": event_row.contradiction_detected,
                "fallback_triggered": event_row.fallback_triggered,
                "fallback_reason": payload.fallback.reason,
                "fallback_mode": event_row.fallback_mode,
                "latency_ms": event_row.latency_ms,
                "timestamp": event_ts.isoformat(),
            },
            max_bytes=settings.event_max_payload_bytes,
            max_chars=settings.event_max_field_chars,
        ),
        status="pending",
    )
    db.add(outbox)
    db.commit()
    db.refresh(event_row)
    return _to_event_data(event_row), False


def list_events(
    db: Session,
    session_id: Optional[str] = None,
    decoy_id: Optional[str] = None,
    service_type: Optional[str] = None,
    protocol: Optional[str] = None,
    event_type: Optional[str] = None,
    source_ip: Optional[str] = None,
    fallback_triggered: Optional[bool] = None,
    contradiction_detected: Optional[bool] = None,
    limit: int = 50,
    offset: int = 0,
) -> PaginatedEventsData:
    """Query captured events with filtering and pagination."""
    stmt = select(HoneypotEvent)
    count_stmt = select(func.count()).select_from(HoneypotEvent)

    effective_protocol = service_type or protocol or event_type
    filters = []
    if session_id:
        filters.append(HoneypotEvent.session_id == session_id)
    if decoy_id:
        filters.append(HoneypotEvent.decoy_id == decoy_id)
    if effective_protocol:
        filters.append(HoneypotEvent.event_type == effective_protocol)
    if source_ip:
        filters.append(HoneypotEvent.source_ip == source_ip)
    if fallback_triggered is not None:
        filters.append(HoneypotEvent.fallback_triggered == fallback_triggered)
    if contradiction_detected is not None:
        filters.append(HoneypotEvent.contradiction_detected == contradiction_detected)

    for cond in filters:
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = db.scalar(count_stmt) or 0
    rows = db.scalars(
        stmt.order_by(HoneypotEvent.timestamp.desc(), HoneypotEvent.sequence_number.asc())
        .offset(offset)
        .limit(limit)
    ).all()

    return PaginatedEventsData(
        items=[_to_event_data(r) for r in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def get_interaction_stats(db: Session) -> InteractionStatsData:
    """Compute live interaction statistics from persisted SQLite sessions and events."""
    total_sessions = db.scalar(select(func.count()).select_from(HoneypotSession)) or 0
    active_sessions = (
        db.scalar(
            select(func.count())
            .select_from(HoneypotSession)
            .where(HoneypotSession.status == "active")
        )
        or 0
    )
    total_events = db.scalar(select(func.count()).select_from(HoneypotEvent)) or 0

    service_rows = db.execute(
        select(HoneypotEvent.event_type, func.count()).group_by(HoneypotEvent.event_type)
    ).all()
    events_by_service = {str(svc): int(cnt) for svc, cnt in service_rows}

    avg_latency = db.scalar(select(func.avg(HoneypotEvent.latency_ms)))
    fallback_count = (
        db.scalar(
            select(func.count())
            .select_from(HoneypotEvent)
            .where(HoneypotEvent.fallback_triggered.is_(True))
        )
        or 0
    )
    contradiction_count = (
        db.scalar(
            select(func.count())
            .select_from(HoneypotEvent)
            .where(HoneypotEvent.contradiction_detected.is_(True))
        )
        or 0
    )
    pending_sync = (
        db.scalar(
            select(func.count())
            .select_from(SyncQueueItem)
            .where(SyncQueueItem.status == "pending")
        )
        or 0
    )

    return InteractionStatsData(
        total_sessions=total_sessions,
        active_sessions=active_sessions,
        total_events=total_events,
        events_by_service=events_by_service,
        average_latency_ms=round(float(avg_latency), 2) if avg_latency is not None else 0.0,
        fallback_count=fallback_count,
        contradiction_count=contradiction_count,
        pending_sync_items=pending_sync,
    )


def prune_expired_events(db: Session, retention_days: int) -> dict[str, int]:
    """Delete events and closed sessions older than `retention_days`."""
    cutoff = utc_now() - timedelta(days=retention_days)
    deleted_events = db.execute(
        delete(HoneypotEvent).where(HoneypotEvent.timestamp < cutoff)
    ).rowcount or 0
    deleted_sessions = db.execute(
        delete(HoneypotSession).where(
            HoneypotSession.ended_at.is_not(None),
            HoneypotSession.ended_at < cutoff,
        )
    ).rowcount or 0
    db.commit()
    return {
        "deleted_events": int(deleted_events),
        "deleted_sessions": int(deleted_sessions),
    }
