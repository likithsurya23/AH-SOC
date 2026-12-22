"""Sanitized attack pattern dataset generation and CSV/JSON research exports."""

import csv
import io
import json
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.sanitization import sanitize_text
from app.db.models import HoneypotEvent, HoneypotSession


def build_sanitized_dataset_records(
    db: Session,
    source_kind: Optional[str] = None,
    service_type: Optional[str] = None,
    limit: int = 500,
) -> List[Dict[str, Any]]:
    """Build chronological, sanitized attack pattern sequences from captured sessions and events."""
    stmt = select(HoneypotSession).order_by(HoneypotSession.started_at.desc()).limit(limit)
    if source_kind and source_kind != "all":
        stmt = stmt.where(HoneypotSession.source_kind == source_kind)
    if service_type and service_type != "all":
        stmt = stmt.where(HoneypotSession.service_type == service_type)

    sessions = db.scalars(stmt).all()
    records: List[Dict[str, Any]] = []

    for sess in sessions:
        events = db.scalars(
            select(HoneypotEvent)
            .where(HoneypotEvent.session_id == sess.session_id)
            .order_by(HoneypotEvent.sequence_number.asc(), HoneypotEvent.timestamp.asc())
        ).all()
        if not events:
            continue

        records.append(
            {
                "session_id": sess.session_id,
                "decoy_id": sess.decoy_id,
                "service_type": sess.service_type,
                "source_kind": sess.source_kind,
                "source_ip": sess.source_ip,
                "responder_mode_used": sess.responder_mode_used,
                "started_at": sess.started_at.isoformat(),
                "ended_at": sess.ended_at.isoformat() if sess.ended_at else None,
                "event_count": len(events),
                "sequence": [
                    {
                        "event_id": evt.event_id,
                        "sequence_number": evt.sequence_number,
                        "timestamp": evt.timestamp.isoformat(),
                        "responder_mode": evt.responder_mode,
                        "model_name": evt.model_name,
                        "command": sanitize_text(evt.command or "", max_chars=2048),
                        "response_text": sanitize_text(evt.response_text or "", max_chars=2048),
                        "latency_ms": evt.latency_ms,
                        "validation_status": evt.validation_status,
                        "contradiction_detected": evt.contradiction_detected,
                        "fallback_triggered": evt.fallback_triggered,
                    }
                    for evt in events
                ],
            }
        )
    return records


def export_dataset_csv(records: List[Dict[str, Any]]) -> str:
    """Flatten chronological attack pattern sequences into sanitized CSV rows."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "session_id",
            "source_kind",
            "service_type",
            "decoy_id",
            "source_ip",
            "sequence_number",
            "event_id",
            "timestamp",
            "responder_mode",
            "model_name",
            "command",
            "response_text",
            "latency_ms",
            "validation_status",
            "contradiction_detected",
            "fallback_triggered",
        ]
    )
    for rec in records:
        for step in rec["sequence"]:
            writer.writerow(
                [
                    rec["session_id"],
                    rec["source_kind"],
                    rec["service_type"],
                    rec["decoy_id"],
                    rec["source_ip"],
                    step["sequence_number"],
                    step["event_id"],
                    step["timestamp"],
                    step["responder_mode"],
                    step["model_name"] or "",
                    step["command"],
                    step["response_text"],
                    step["latency_ms"] if step["latency_ms"] is not None else "",
                    step["validation_status"],
                    step["contradiction_detected"],
                    step["fallback_triggered"],
                ]
            )
    return buf.getvalue()


def export_dataset_json(records: List[Dict[str, Any]], source_kind: str) -> str:
    return json.dumps(
        {
            "dataset_type": "ah_server_attack_patterns",
            "source_kind_filter": source_kind,
            "session_count": len(records),
            "sessions": records,
        },
        indent=2,
    )
