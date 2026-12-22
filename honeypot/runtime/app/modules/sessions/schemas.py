from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class SessionCreateIngestRequest(BaseModel):
    sessionId: str = Field(..., min_length=1, max_length=128)
    decoyId: str = Field(..., min_length=1, max_length=128)
    serviceType: str = Field(..., min_length=1, max_length=32)
    sourceIp: str = Field(..., min_length=1, max_length=64)
    sourcePort: Optional[int] = Field(default=None, ge=0, le=65535)
    sourceKind: str = Field(default="operational", max_length=32)
    responderModeUsed: str = Field(default="rule_based", max_length=64)
    startedAt: Optional[datetime] = None
    metadata: Optional[Dict[str, Any]] = None


class SessionCloseIngestRequest(BaseModel):
    status: str = Field(default="closed", max_length=32)
    endedAt: Optional[datetime] = None


class SessionData(BaseModel):
    session_id: str
    decoy_id: str
    service_type: str
    source_ip: str
    source_port: Optional[int]
    source_kind: str
    responder_mode_used: str
    status: str
    event_count: int
    started_at: datetime
    ended_at: Optional[datetime]
    last_activity_at: Optional[datetime]
    metadata: Optional[Dict[str, Any]] = None


class PaginatedSessionsData(BaseModel):
    items: list[SessionData]
    total: int
    limit: int
    offset: int
