from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

DecoyServiceType = Literal["ssh", "http", "database"]
ResponderModeType = Literal["rule_based", "llm_no_validation", "llm_with_validation"]


class DecoyCreateRequest(BaseModel):
    decoy_id: Optional[str] = Field(
        default=None,
        pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{1,62}$",
        description="Optional unique decoy identifier; auto-generated if omitted.",
    )
    service_type: DecoyServiceType
    host_port: Optional[int] = Field(default=None, ge=1024, le=65535)
    responder_mode: ResponderModeType = "rule_based"
    cpu_limit_millicores: Optional[int] = Field(default=None, ge=100, le=4000)
    memory_limit_mb: Optional[int] = Field(default=None, ge=64, le=4096)
    auto_start: bool = False
    start_immediately: bool = False


class DecoyConfigUpdateRequest(BaseModel):
    responder_mode: Optional[ResponderModeType] = None
    cpu_limit_millicores: Optional[int] = Field(default=None, ge=100, le=4000)
    memory_limit_mb: Optional[int] = Field(default=None, ge=64, le=4096)
    auto_start: Optional[bool] = None


class DecoyData(BaseModel):
    decoy_id: str
    service_type: str
    status: str
    container_name: Optional[str]
    container_id: Optional[str]
    image: str
    bind_host: str
    container_port: int
    host_port: int
    responder_mode: str
    cpu_limit_millicores: int
    memory_limit_mb: int
    network_mode: str
    auto_start: bool
    last_reconciled_at: Optional[datetime]
    last_error: Optional[str]
    created_at: datetime
    updated_at: datetime


class DecoyLifecycleData(BaseModel):
    decoy: DecoyData
    action: str
    idempotent: bool


class DecoyHealthData(BaseModel):
    decoy_id: str
    db_status: str
    docker_status: str
    running: bool
    health_status: Optional[str]
    restart_count: int
    started_at: Optional[str]
    finished_at: Optional[str]


class DecoyResourcesData(BaseModel):
    decoy_id: str
    container_id: str
    cpu_percent: float
    memory_usage_mb: float
    memory_limit_mb: float
    memory_percent: float
    network_rx_bytes: int
    network_tx_bytes: int
    pids: int


class DecoyLogsData(BaseModel):
    decoy_id: str
    container_id: str
    tail: int
    logs: str


class ReconcileReportData(BaseModel):
    docker_reachable: bool
    checked_decoys: int
    updated_decoys: int
    missing_containers: int
