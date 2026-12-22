from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class SocConnectivityData(BaseModel):
    independent_mode: bool
    sync_enabled: bool
    configured: bool
    auth_configured: bool
    hmac_signing_enabled: bool
    connectivity: str
    detail: Optional[str] = None
    registered_with_soc: bool = False
    soc_registration_id: Optional[str] = None
    last_registered_at: Optional[datetime] = None
    last_heartbeat_at: Optional[datetime] = None
    last_heartbeat_status: Optional[str] = None
    last_sync_at: Optional[datetime] = None
    last_sync_error: Optional[str] = None
    pending_sync_items: int
    total_synced_items: int = 0
    total_failed_deliveries: int = 0


class SocAuthVerifyData(BaseModel):
    authenticated: bool
    auth_mode: str
    server_id: str


class RemoteControlRequestPayload(BaseModel):
    request_id: str = Field(..., min_length=1, max_length=128)
    command_type: str = Field(..., min_length=1, max_length=64)
    target_decoy_id: Optional[str] = Field(default=None, max_length=128)
    params: Dict[str, Any] = Field(default_factory=dict)
    requested_by: Optional[str] = Field(default="soc-backend", max_length=128)
    expires_at: Optional[datetime] = None


class RemoteControlResultData(BaseModel):
    request_id: str
    command_type: str
    status: str
    idempotent: bool
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None


class RemoteControlHistoryItem(BaseModel):
    request_id: str
    command_type: str
    target_decoy_id: Optional[str]
    status: str
    requested_by: Optional[str]
    issued_at: datetime
    executed_at: Optional[datetime]
    result: Optional[Dict[str, Any]] = None
    error_message: Optional[str] = None
