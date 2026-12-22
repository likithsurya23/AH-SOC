"""Allowlisted, idempotent, expiration-checked remote control executor for SOC commands."""

import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppException
from app.core.security import audit_logger
from app.db.models import RemoteControlRequest
from app.infrastructure.docker_runtime import DockerRuntimeAdapter
from app.infrastructure.soc_sync import SocSyncClient
from app.modules.ai_engine.schemas import AiConfigUpdateRequest
from app.modules.ai_engine.worker import ai_worker
from app.modules.decoys.schemas import DecoyConfigUpdateRequest, DecoyCreateRequest
from app.modules.decoys.service import decoy_runtime_manager
from app.modules.integration.schemas import (
    RemoteControlHistoryItem,
    RemoteControlRequestPayload,
    RemoteControlResultData,
)
from app.modules.runtime.service import get_or_create_server_identity

logger = logging.getLogger("ah_server.control")

ALLOWED_CONTROL_OPERATIONS = {
    "decoy.create",
    "decoy.config",
    "decoy.start",
    "decoy.stop",
    "decoy.restart",
    "decoy.delete",
    "decoy.rotate_token",
    "ai.config",
    "ai.model.load",
    "ai.model.unload",
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_history_item(row: RemoteControlRequest) -> RemoteControlHistoryItem:
    result_obj = None
    if row.result_json:
        try:
            result_obj = json.loads(row.result_json)
        except json.JSONDecodeError:
            result_obj = None
    return RemoteControlHistoryItem(
        request_id=row.request_id,
        command_type=row.command_type,
        target_decoy_id=row.target_decoy_id,
        status=row.status,
        requested_by=row.requested_by,
        issued_at=row.issued_at,
        executed_at=row.executed_at,
        result=result_obj,
        error_message=row.error_message,
    )


async def execute_remote_control(
    db: Session,
    payload: RemoteControlRequestPayload,
    settings: Settings,
    runtime: DockerRuntimeAdapter,
    soc_client: Optional[SocSyncClient] = None,
) -> RemoteControlResultData:
    """Validate, deduplicate, and execute an allowlisted SOC remote control command."""
    # 1. Idempotency check
    existing = db.execute(
        select(RemoteControlRequest).where(RemoteControlRequest.request_id == payload.request_id)
    ).scalar_one_or_none()
    if existing is not None:
        parsed_result = json.loads(existing.result_json) if existing.result_json else None
        return RemoteControlResultData(
            request_id=existing.request_id,
            command_type=existing.command_type,
            status=existing.status,
            idempotent=True,
            result=parsed_result,
            error_message=existing.error_message,
        )

    now = utc_now()
    # 2. Operation allowlist check
    if payload.command_type not in ALLOWED_CONTROL_OPERATIONS:
        audit_logger.warning(
            "CONTROL_REJECTED | request_id=%s | command_type=%s | reason=unsupported_operation",
            payload.request_id,
            payload.command_type,
        )
        rejected = RemoteControlRequest(
            request_id=payload.request_id,
            command_type=payload.command_type,
            target_decoy_id=payload.target_decoy_id,
            payload_json=json.dumps(payload.params),
            status="rejected",
            requested_by=payload.requested_by,
            issued_at=now,
            executed_at=now,
            error_message=f"Operation '{payload.command_type}' is not in the allowlist",
        )
        db.add(rejected)
        db.commit()
        raise AppException(
            code="UNSUPPORTED_CONTROL_OPERATION",
            message=f"Operation '{payload.command_type}' is not permitted",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    # 3. Expiration check
    if payload.expires_at is not None:
        exp = payload.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp < now:
            audit_logger.warning(
                "CONTROL_REJECTED | request_id=%s | command_type=%s | reason=expired",
                payload.request_id,
                payload.command_type,
            )
            expired_row = RemoteControlRequest(
                request_id=payload.request_id,
                command_type=payload.command_type,
                target_decoy_id=payload.target_decoy_id,
                payload_json=json.dumps(payload.params),
                status="rejected",
                requested_by=payload.requested_by,
                issued_at=now,
                executed_at=now,
                error_message="Remote control request has expired",
            )
            db.add(expired_row)
            db.commit()
            raise AppException(
                code="CONTROL_REQUEST_EXPIRED",
                message="Remote control request has expired",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    record = RemoteControlRequest(
        request_id=payload.request_id,
        command_type=payload.command_type,
        target_decoy_id=payload.target_decoy_id,
        payload_json=json.dumps(payload.params),
        status="executing",
        requested_by=payload.requested_by,
        issued_at=now,
    )
    db.add(record)
    db.commit()

    result_data: Dict[str, Any] = {}
    try:
        cmd = payload.command_type
        params = payload.params or {}
        decoy_id = payload.target_decoy_id or params.get("decoy_id")

        if cmd == "decoy.create":
            req = DecoyCreateRequest(**params)
            res = await decoy_runtime_manager.create_decoy(db, req, settings, runtime)
            result_data = res.model_dump(mode="json")
        elif cmd == "decoy.config":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            req = DecoyConfigUpdateRequest(**params)
            res = await decoy_runtime_manager.update_config(db, decoy_id, req, settings)
            result_data = res.model_dump(mode="json")
        elif cmd == "decoy.start":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            res = await decoy_runtime_manager.start_decoy(db, decoy_id, runtime)
            result_data = res.model_dump(mode="json")
        elif cmd == "decoy.stop":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            res = await decoy_runtime_manager.stop_decoy(db, decoy_id, runtime)
            result_data = res.model_dump(mode="json")
        elif cmd == "decoy.restart":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            res = await decoy_runtime_manager.restart_decoy(db, decoy_id, runtime)
            result_data = res.model_dump(mode="json")
        elif cmd == "decoy.delete":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            result_data = await decoy_runtime_manager.delete_decoy(db, decoy_id, runtime)
        elif cmd == "decoy.rotate_token":
            if not decoy_id:
                raise AppException("MISSING_DECOY_ID", "target_decoy_id is required", status.HTTP_400_BAD_REQUEST)
            result_data = await decoy_runtime_manager.rotate_decoy_token(db, decoy_id)
        elif cmd == "ai.config":
            req = AiConfigUpdateRequest(**params)
            result_data = ai_worker.update_config(req).model_dump(mode="json")
        elif cmd == "ai.model.load":
            res = await ai_worker.load_model(
                model_id=params.get("model_id"),
                revision=params.get("revision"),
            )
            result_data = res.model_dump(mode="json")
        elif cmd == "ai.model.unload":
            res = await ai_worker.unload_model()
            result_data = res.model_dump(mode="json")

        record.status = "completed"
        record.executed_at = utc_now()
        record.result_json = json.dumps(result_data, default=str)
        db.commit()

        audit_logger.info(
            "CONTROL_EXECUTED | request_id=%s | command_type=%s | target=%s | by=%s",
            payload.request_id,
            payload.command_type,
            decoy_id or "-",
            payload.requested_by or "soc",
        )
    except Exception as exc:
        record.status = "failed"
        record.executed_at = utc_now()
        record.error_message = getattr(exc, "message", str(exc))
        db.commit()
        audit_logger.warning(
            "CONTROL_FAILED | request_id=%s | command_type=%s | error=%s",
            payload.request_id,
            payload.command_type,
            record.error_message,
        )
        raise

    # Best-effort async report back to SOC if configured
    soc = soc_client or SocSyncClient(settings)
    if soc.is_configured():
        identity = get_or_create_server_identity(db, settings)
        try:
            await soc.report_control_result(
                identity.server_id,
                record.request_id,
                {
                    "request_id": record.request_id,
                    "status": record.status,
                    "result": result_data,
                    "executed_at": record.executed_at.isoformat() if record.executed_at else None,
                },
            )
        except Exception as exc:
            logger.warning("Failed to report control result %s to SOC: %s", record.request_id, exc)

    return RemoteControlResultData(
        request_id=record.request_id,
        command_type=record.command_type,
        status=record.status,
        idempotent=False,
        result=result_data,
        error_message=None,
    )


def list_control_history(db: Session, limit: int = 30) -> List[RemoteControlHistoryItem]:
    rows = db.scalars(
        select(RemoteControlRequest)
        .order_by(RemoteControlRequest.issued_at.desc())
        .limit(limit)
    ).all()
    return [_to_history_item(r) for r in rows]
