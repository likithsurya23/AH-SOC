"""Reliable background synchronization worker for registration, heartbeats, and outbox delivery."""

import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.models import SyncQueueItem
from app.db.session import SessionLocal
from app.infrastructure.soc_sync import SocSyncClient
from app.modules.decoys.service import decoy_runtime_manager
from app.modules.runtime.service import (
    get_or_create_server_identity,
    get_runtime_status,
    get_server_info,
)

logger = logging.getLogger("ah_server.soc_sync")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def compute_backoff_seconds(retry_count: int) -> int:
    """Exponential retry backoff capped at 300 seconds."""
    return min(300, 5 * (2 ** max(0, retry_count - 1)))


async def register_with_soc(
    db: Session,
    settings: Settings,
    client: Optional[SocSyncClient] = None,
) -> Dict[str, Any]:
    """Persistently register this AH-Server instance with the external SOC backend."""
    identity = get_or_create_server_identity(db, settings)
    soc = client or SocSyncClient(settings)
    if not soc.is_configured():
        return {
            "registered": identity.registered_with_soc,
            "skipped": True,
            "reason": "SOC integration disabled or unconfigured",
        }

    info = get_server_info(db, settings)
    payload = {
        "server_id": info.server_id,
        "app_name": info.app_name,
        "app_version": info.app_version,
        "environment": info.environment,
        "hostname": info.hostname,
        "platform": info.platform,
        "capabilities": ["ssh", "http", "database", "ai_ssh_worker", "docker_runtime"],
    }
    try:
        resp = await soc.register_server(payload)
        identity.registered_with_soc = True
        identity.soc_registration_id = str(resp.get("registration_id") or info.server_id)
        identity.last_registered_at = utc_now()
        db.commit()
        return {
            "registered": True,
            "skipped": False,
            "registration_id": identity.soc_registration_id,
        }
    except Exception as exc:
        logger.warning("SOC registration failed (operating independently): %s", exc)
        return {
            "registered": identity.registered_with_soc,
            "skipped": False,
            "error": str(exc),
        }


async def send_soc_heartbeat(
    db: Session,
    settings: Settings,
    client: Optional[SocSyncClient] = None,
) -> Dict[str, Any]:
    """Report server health, psutil metrics, and decoy summary to the SOC backend."""
    identity = get_or_create_server_identity(db, settings)
    soc = client or SocSyncClient(settings)
    if not soc.is_configured():
        return {"sent": False, "status": "disabled"}

    runtime = get_runtime_status(db, settings)
    decoys = decoy_runtime_manager.list_decoys(db)
    payload = {
        "server_id": identity.server_id,
        "status": "ready",
        "cpu_percent": runtime.cpu.percent,
        "memory_percent": runtime.memory.percent,
        "disk_percent": runtime.disk.percent,
        "uptime_seconds": runtime.process.uptime_seconds,
        "decoys": [
            {
                "decoy_id": d.decoy_id,
                "service_type": d.service_type,
                "status": d.status,
                "host_port": d.host_port,
            }
            for d in decoys
        ],
        "pending_sync_items": runtime.database_counts.pending_sync_items,
    }

    now = utc_now()
    try:
        await soc.send_heartbeat(identity.server_id, payload)
        identity.last_heartbeat_at = now
        identity.last_heartbeat_status = "ok"
        db.commit()
        return {"sent": True, "status": "ok"}
    except Exception as exc:
        identity.last_heartbeat_at = now
        identity.last_heartbeat_status = "unreachable"
        db.commit()
        logger.warning("SOC heartbeat failed (operating independently): %s", exc)
        return {"sent": False, "status": "unreachable", "error": str(exc)}


async def process_sync_batch(
    db: Session,
    settings: Settings,
    client: Optional[SocSyncClient] = None,
) -> Dict[str, Any]:
    """Deliver a batch of pending transactional outbox items with ack & retry backoff."""
    identity = get_or_create_server_identity(db, settings)
    soc = client or SocSyncClient(settings)
    if not soc.is_configured():
        return {"processed": 0, "acked": 0, "failed": 0, "skipped": True}

    now = utc_now()
    items = list(
        db.scalars(
            select(SyncQueueItem)
            .where(
                SyncQueueItem.status == "pending",
                or_(
                    SyncQueueItem.next_retry_at.is_(None),
                    SyncQueueItem.next_retry_at <= now,
                ),
            )
            .order_by(SyncQueueItem.id.asc())
            .limit(settings.soc_sync_batch_size)
        ).all()
    )
    if not items:
        return {"processed": 0, "acked": 0, "failed": 0, "skipped": False}

    batch_payload: List[Dict[str, Any]] = []
    for item in items:
        try:
            parsed = json.loads(item.payload_json)
        except json.JSONDecodeError:
            parsed = {"raw": item.payload_json}
        batch_payload.append(
            {
                "outbox_id": item.id,
                "entity_type": item.entity_type,
                "entity_id": item.entity_id,
                "operation": item.operation,
                "payload": parsed,
                "created_at": item.created_at.isoformat(),
            }
        )

    acked_count = 0
    failed_count = 0
    try:
        resp = await soc.push_sync_batch(identity.server_id, batch_payload)
        acked_ids = set(resp.get("acked_ids") or [])
        duplicate_ids = set(resp.get("duplicate_ids") or [])
        all_acked = acked_ids | duplicate_ids
        # If SOC returns `{acknowledged: true}` without per-id list, treat full batch as acked
        if not all_acked and resp.get("acknowledged") is True:
            all_acked = {item.id for item in items}

        failed_map = {
            f.get("outbox_id"): f.get("error", "Rejected by SOC")
            for f in (resp.get("failed_items") or [])
            if isinstance(f, dict)
        }

        for item in items:
            if item.id in all_acked:
                item.status = "acked"
                item.last_error = None
                acked_count += 1
            else:
                item.retry_count += 1
                item.last_error = failed_map.get(item.id, "Unacknowledged by SOC")
                if item.retry_count >= settings.soc_sync_max_retries:
                    item.status = "failed"
                else:
                    item.next_retry_at = now + timedelta(
                        seconds=compute_backoff_seconds(item.retry_count)
                    )
                failed_count += 1

        identity.last_sync_at = now
        identity.last_sync_error = None
        identity.total_synced_items += acked_count
        identity.total_failed_deliveries += failed_count
        db.commit()
    except Exception as exc:
        err_msg = str(exc)
        for item in items:
            item.retry_count += 1
            item.last_error = err_msg
            if item.retry_count >= settings.soc_sync_max_retries:
                item.status = "failed"
            else:
                item.next_retry_at = now + timedelta(
                    seconds=compute_backoff_seconds(item.retry_count)
                )
            failed_count += 1

        identity.last_sync_at = now
        identity.last_sync_error = err_msg
        identity.total_failed_deliveries += failed_count
        db.commit()
        logger.warning("SOC batch sync failed (queued for retry): %s", err_msg)

    return {
        "processed": len(items),
        "acked": acked_count,
        "failed": failed_count,
        "skipped": False,
    }


class SocBackgroundCoordinator:
    """Manages periodic registration, heartbeat, and outbox sync without blocking local decoys."""

    def __init__(self) -> None:
        self._task: Optional[asyncio.Task] = None
        self._stop_event = asyncio.Event()

    async def start(self) -> None:
        settings = get_settings()
        if not settings.soc_sync_enabled:
            logger.info("SOC background sync disabled (standalone mode)")
            return
        self._stop_event.clear()
        self._task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        self._stop_event.set()
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _run_loop(self) -> None:
        settings = get_settings()
        last_hb = 0.0
        with SessionLocal() as db:
            await register_with_soc(db, settings)

        while not self._stop_event.is_set():
            try:
                with SessionLocal() as db:
                    await process_sync_batch(db, settings)
                    now_ts = asyncio.get_running_loop().time()
                    if now_ts - last_hb >= settings.soc_heartbeat_interval_seconds:
                        await send_soc_heartbeat(db, settings)
                        last_hb = now_ts
            except Exception as exc:
                logger.warning("SOC background loop error: %s", exc)

            try:
                await asyncio.wait_for(
                    self._stop_event.wait(),
                    timeout=settings.soc_sync_interval_seconds,
                )
            except asyncio.TimeoutError:
                pass


soc_coordinator = SocBackgroundCoordinator()
