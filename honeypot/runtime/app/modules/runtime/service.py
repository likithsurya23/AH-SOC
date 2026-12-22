import os
import platform
import socket
import time
import uuid
from datetime import datetime, timezone

import psutil
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import (
    Decoy,
    HoneypotEvent,
    HoneypotSession,
    RemoteControlRequest,
    ServerConfig,
    SyncQueueItem,
)
from app.modules.runtime.schemas import (
    CpuMetrics,
    DatabaseCounts,
    DiskMetrics,
    MemoryMetrics,
    ProcessMetrics,
    RuntimeStatusData,
    ServerInfoData,
)

PROCESS_START_TIME = time.time()
PROCESS_STARTED_AT_ISO = datetime.now(timezone.utc).isoformat()


def get_or_create_server_identity(db: Session, settings: Settings) -> ServerConfig:
    """Retrieve persistent server identity from SQLite or initialize it once."""
    config = db.execute(select(ServerConfig).limit(1)).scalar_one_or_none()
    if config is not None:
        return config

    config = ServerConfig(
        server_id=f"ah-{uuid.uuid4()}",
        server_name=settings.app_name,
        environment=settings.app_env,
    )
    db.add(config)
    db.commit()
    db.refresh(config)
    return config


def get_server_info(db: Session, settings: Settings) -> ServerInfoData:
    """Return persistent server identification and host platform metadata."""
    identity = get_or_create_server_identity(db, settings)
    return ServerInfoData(
        server_id=identity.server_id,
        app_name=settings.app_name,
        app_version=settings.app_version,
        environment=settings.app_env,
        hostname=socket.gethostname(),
        platform=platform.platform(),
        python_version=platform.python_version(),
        started_at=PROCESS_STARTED_AT_ISO,
    )


def get_runtime_status(db: Session, settings: Settings) -> RuntimeStatusData:
    """Collect real-time system resource usage via psutil and local SQLite counts."""
    identity = get_or_create_server_identity(db, settings)

    vm = psutil.virtual_memory()
    disk = psutil.disk_usage(str(settings.storage_dir))
    proc = psutil.Process(os.getpid())
    proc_mem = proc.memory_info()

    decoy_count = db.scalar(select(func.count()).select_from(Decoy)) or 0
    session_count = db.scalar(select(func.count()).select_from(HoneypotSession)) or 0
    event_count = db.scalar(select(func.count()).select_from(HoneypotEvent)) or 0
    pending_sync = (
        db.scalar(
            select(func.count())
            .select_from(SyncQueueItem)
            .where(SyncQueueItem.status == "pending")
        )
        or 0
    )
    pending_remote = (
        db.scalar(
            select(func.count())
            .select_from(RemoteControlRequest)
            .where(RemoteControlRequest.status == "queued")
        )
        or 0
    )

    return RuntimeStatusData(
        server_id=identity.server_id,
        cpu=CpuMetrics(
            percent=psutil.cpu_percent(interval=None),
            logical_cores=psutil.cpu_count(logical=True),
        ),
        memory=MemoryMetrics(
            total_mb=round(vm.total / (1024 * 1024), 2),
            available_mb=round(vm.available / (1024 * 1024), 2),
            used_mb=round(vm.used / (1024 * 1024), 2),
            percent=vm.percent,
        ),
        disk=DiskMetrics(
            path=str(settings.storage_dir),
            total_gb=round(disk.total / (1024 * 1024 * 1024), 2),
            free_gb=round(disk.free / (1024 * 1024 * 1024), 2),
            percent=disk.percent,
        ),
        process=ProcessMetrics(
            pid=proc.pid,
            uptime_seconds=round(time.time() - PROCESS_START_TIME, 2),
            rss_mb=round(proc_mem.rss / (1024 * 1024), 2),
            threads=proc.num_threads(),
        ),
        database_counts=DatabaseCounts(
            decoys=decoy_count,
            sessions=session_count,
            events=event_count,
            pending_sync_items=pending_sync,
            pending_remote_requests=pending_remote,
        ),
    )
