from typing import Optional

from pydantic import BaseModel


class ServerInfoData(BaseModel):
    server_id: str
    app_name: str
    app_version: str
    environment: str
    hostname: str
    platform: str
    python_version: str
    started_at: str


class CpuMetrics(BaseModel):
    percent: float
    logical_cores: Optional[int]


class MemoryMetrics(BaseModel):
    total_mb: float
    available_mb: float
    used_mb: float
    percent: float


class DiskMetrics(BaseModel):
    path: str
    total_gb: float
    free_gb: float
    percent: float


class ProcessMetrics(BaseModel):
    pid: int
    uptime_seconds: float
    rss_mb: float
    threads: int


class DatabaseCounts(BaseModel):
    decoys: int
    sessions: int
    events: int
    pending_sync_items: int
    pending_remote_requests: int


class RuntimeStatusData(BaseModel):
    server_id: str
    cpu: CpuMetrics
    memory: MemoryMetrics
    disk: DiskMetrics
    process: ProcessMetrics
    database_counts: DatabaseCounts
