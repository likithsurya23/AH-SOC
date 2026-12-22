from datetime import datetime
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field


class ValidationMetadata(BaseModel):
    checked: bool = False
    valid: Optional[bool] = None
    status: str = "not_applicable"
    failureReason: Optional[str] = None
    contradictionDetected: bool = False


class FallbackMetadata(BaseModel):
    triggered: bool = False
    reason: Optional[str] = None
    fallbackMode: Optional[str] = None


class EventIngestRequest(BaseModel):
    eventId: str = Field(..., min_length=1, max_length=128)
    sequenceNumber: int = Field(default=0, ge=0)
    serviceType: str = Field(..., min_length=1, max_length=32)
    sourceIp: str = Field(..., min_length=1, max_length=64)
    timestamp: Optional[datetime] = None
    sourceKind: str = Field(default="operational", max_length=32)
    responderMode: str = Field(default="rule_based", max_length=64)
    modelName: Optional[str] = Field(default=None, max_length=128)
    modelRevision: Optional[str] = Field(default=None, max_length=64)
    generatedResponse: Optional[str] = None
    expectedOutcome: Optional[str] = None
    finalResponse: Optional[str] = None
    latencyMs: Optional[float] = Field(default=None, ge=0.0)
    validation: ValidationMetadata = Field(default_factory=ValidationMetadata)
    fallback: FallbackMetadata = Field(default_factory=FallbackMetadata)
    ssh: Optional[Dict[str, Any]] = None
    http: Optional[Dict[str, Any]] = None
    database: Optional[Dict[str, Any]] = None


class EventData(BaseModel):
    event_id: str
    session_id: str
    decoy_id: str
    sequence_number: int
    event_type: str
    source_ip: str
    source_kind: str
    responder_mode: str
    model_name: Optional[str]
    model_revision: Optional[str]
    validation_checked: bool
    validation_valid: Optional[bool]
    validation_status: str
    contradiction_detected: bool
    fallback_triggered: bool
    fallback_mode: Optional[str]
    command: Optional[str]
    response_text: Optional[str]
    payload: Optional[Dict[str, Any]] = None
    latency_ms: Optional[float]
    timestamp: datetime


class PaginatedEventsData(BaseModel):
    items: list[EventData]
    total: int
    limit: int
    offset: int


class InteractionStatsData(BaseModel):
    total_sessions: int
    active_sessions: int
    total_events: int
    events_by_service: Dict[str, int]
    average_latency_ms: float
    fallback_count: int
    contradiction_count: int
    pending_sync_items: int
