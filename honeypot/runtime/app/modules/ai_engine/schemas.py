from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

ResponderModeType = Literal["rule_based", "llm_no_validation", "llm_with_validation"]
DeviceModeType = Literal["auto", "cpu", "cuda"]


class AiStatusData(BaseModel):
    enabled: bool
    model_loaded: bool
    loading: bool = False
    inference_validated: bool = False
    status: str  # "ready" | "loading" | "fallback_only" | "unloaded" | "error"
    load_stage: str = "unloaded"
    model_id: str
    revision: str
    device: str
    local_files_only: bool
    hf_token_configured: bool
    approved_models: List[str]
    max_concurrent_inferences: int
    active_sessions: int
    process_rss_mb: float
    model_memory_mb: Optional[float] = None
    load_time_seconds: Optional[float] = None
    load_error: Optional[str] = None


class AiConfigData(BaseModel):
    model_id: str
    revision: str
    local_files_only: bool
    device: str
    max_new_tokens: int
    temperature: float
    inference_timeout_seconds: float
    max_concurrent_inferences: int


class AiConfigUpdateRequest(BaseModel):
    model_id: Optional[str] = None
    revision: Optional[str] = Field(default=None, min_length=1, max_length=64)
    local_files_only: Optional[bool] = None
    device: Optional[DeviceModeType] = None
    max_new_tokens: Optional[int] = Field(default=None, ge=16, le=512)
    temperature: Optional[float] = Field(default=None, ge=0.0, le=1.5)
    inference_timeout_seconds: Optional[float] = Field(default=None, ge=1.0, le=60.0)


class AiModelLoadRequest(BaseModel):
    model_id: Optional[str] = None
    revision: Optional[str] = None


class CurrentModelMetrics(BaseModel):
    model_id: str
    inferences_total: int
    llm_inferences_total: int
    fallbacks_total: int
    contradictions_total: int
    average_ssh_latency_ms: float
    average_llm_latency_ms: float
    fallback_reasons: Dict[str, int] = Field(default_factory=dict)


class TrafficSliceMetrics(BaseModel):
    events: int
    llm_events: int
    fallbacks: int
    contradictions: int
    avg_latency_ms: float


class HistoricalResponderMetrics(BaseModel):
    operational: TrafficSliceMetrics
    evaluation: TrafficSliceMetrics
    models_observed: List[str] = Field(default_factory=list)
    fallback_reasons: Dict[str, int] = Field(default_factory=dict)


class AiMetricsData(BaseModel):
    worker_inferences_total: int
    worker_fallbacks_total: int
    worker_contradictions_total: int
    worker_average_latency_ms: float
    persisted_ssh_events: int
    persisted_fallbacks: int
    persisted_contradictions: int
    persisted_average_latency_ms: float
    current_model: CurrentModelMetrics
    historical: HistoricalResponderMetrics


class AiRespondRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    username: str = Field(default="root", min_length=1, max_length=64)
    command: str = Field(..., min_length=1, max_length=2048)
    responder_mode: ResponderModeType = "llm_with_validation"


class AiRespondData(BaseModel):
    session_id: str
    command: str
    output: str
    exit_code: int
    working_directory: str
    latency_ms: float
    llm_latency_ms: Optional[float] = None
    responder_mode: str
    model_name: Optional[str]
    model_revision: Optional[str]
    validation_checked: bool
    validation_valid: Optional[bool]
    validation_status: str
    validation_failure_reason: Optional[str]
    contradiction_detected: bool
    fallback_triggered: bool
    fallback_reason: Optional[str]
    fallback_mode: Optional[str]
    should_exit: bool
