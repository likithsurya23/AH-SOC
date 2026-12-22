from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

EvaluationTargetMode = Literal[
    "rule_based",
    "llm_no_validation",
    "llm_with_validation",
    "cowrie_baseline",
]


class EvaluationScenarioSummary(BaseModel):
    filename: str
    dataset_name: str
    dataset_version: str
    description: str
    scenario_count: int
    total_commands: int


class EvaluationStartRequest(BaseModel):
    scenario_file: str = Field(default="ssh_eval_v1.json", min_length=1, max_length=128)
    target_mode: EvaluationTargetMode
    run_sync: bool = Field(
        default=False,
        description="Execute synchronously and return completed run (useful for automated tests).",
    )


class RealismReviewRequest(BaseModel):
    reply_realism_score: float = Field(..., ge=1.0, le=5.0)
    realism_notes: Optional[str] = Field(default=None, max_length=2000)
    reviewed_by: str = Field(default="researcher", min_length=1, max_length=128)


class EvaluationRunData(BaseModel):
    run_id: str
    dataset_name: str
    dataset_version: str
    scenario_file: str
    target_mode: str
    status: str
    progress_percent: float
    total_commands: int
    completed_commands: int
    model_name: Optional[str]
    model_revision: Optional[str]
    hardware_info: Optional[Dict[str, Any]] = None
    config: Optional[Dict[str, Any]] = None
    avg_latency_ms: Optional[float]
    p95_latency_ms: Optional[float]
    state_consistency_rate: Optional[float]
    validation_success_rate: Optional[float]
    fallback_rate: Optional[float]
    avg_interaction_depth: Optional[float]
    avg_session_duration_ms: Optional[float]
    event_capture_completeness: Optional[float]
    peak_rss_mb: Optional[float]
    reply_realism_score: Optional[float]
    realism_notes: Optional[str]
    reviewed_by: Optional[str]
    reviewed_at: Optional[datetime]
    error_message: Optional[str]
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    created_at: datetime
