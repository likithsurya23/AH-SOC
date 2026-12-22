from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class ServerConfig(Base):
    """Persistent server identity and runtime configuration."""

    __tablename__ = "server_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    server_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    server_name: Mapped[str] = mapped_column(String(128), nullable=False)
    environment: Mapped[str] = mapped_column(String(64), nullable=False, default="development")
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    registered_with_soc: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    soc_registration_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    last_registered_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_heartbeat_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_heartbeat_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_sync_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    total_synced_items: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_failed_deliveries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class Decoy(Base):
    """Registered decoy service metadata and Docker runtime lifecycle state."""

    __tablename__ = "decoys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    decoy_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    service_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="created")
    container_name: Mapped[Optional[str]] = mapped_column(String(128), unique=True, nullable=True, index=True)
    container_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    image: Mapped[str] = mapped_column(String(256), nullable=False, default="")
    bind_host: Mapped[str] = mapped_column(String(64), nullable=False, default="0.0.0.0")
    container_port: Mapped[int] = mapped_column(Integer, nullable=False, default=2222)
    bind_port: Mapped[int] = mapped_column(Integer, nullable=False)
    responder_mode: Mapped[str] = mapped_column(String(64), nullable=False, default="rule_based")
    cpu_limit_millicores: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    memory_limit_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=256)
    network_mode: Mapped[str] = mapped_column(String(64), nullable=False, default="isolated")
    auto_start: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_heartbeat_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_reconciled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ingestion_token_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    previous_ingestion_token_hash: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    token_rotated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    sessions: Mapped[list["HoneypotSession"]] = relationship(back_populates="decoy")


class HoneypotSession(Base):
    """Captured attacker or evaluation interaction session."""

    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    decoy_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("decoys.decoy_id", ondelete="RESTRICT"), nullable=False, index=True
    )
    service_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    source_ip: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    source_port: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    source_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="operational")
    responder_mode_used: Mapped[str] = mapped_column(String(64), nullable=False, default="rule_based")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    ended_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="active", index=True)
    event_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    last_activity_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    metadata_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    decoy: Mapped["Decoy"] = relationship(back_populates="sessions")
    events: Mapped[list["HoneypotEvent"]] = relationship(back_populates="session")


class HoneypotEvent(Base):
    """Individual protocol/command interaction event within a session."""

    __tablename__ = "events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    event_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    session_id: Mapped[str] = mapped_column(
        String(128), ForeignKey("sessions.session_id", ondelete="CASCADE"), nullable=False, index=True
    )
    decoy_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    sequence_number: Mapped[int] = mapped_column(Integer, nullable=False, default=0, index=True)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    source_ip: Mapped[str] = mapped_column(String(64), nullable=False, default="", index=True)
    source_kind: Mapped[str] = mapped_column(String(32), nullable=False, default="operational")
    responder_mode: Mapped[str] = mapped_column(String(64), nullable=False, default="rule_based")
    model_name: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    model_revision: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    validation_checked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    validation_valid: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    validation_status: Mapped[str] = mapped_column(String(32), nullable=False, default="not_applicable")
    contradiction_detected: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    fallback_triggered: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    fallback_mode: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    command: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    response_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    payload_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    latency_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    session: Mapped["HoneypotSession"] = relationship(back_populates="events")


class SyncQueueItem(Base):
    """Outbox queue for reliable asynchronous synchronization with the SOC backend."""

    __tablename__ = "sync_queue"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    entity_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    operation: Mapped[str] = mapped_column(String(32), nullable=False, default="upsert")
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending", index=True)
    retry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_retry_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )


class RemoteControlRequest(Base):
    """Audit log and execution state for remote control commands issued by the SOC backend."""

    __tablename__ = "remote_control_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    request_id: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    command_type: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    target_decoy_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True, index=True)
    payload_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued", index=True)
    requested_by: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    executed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    result_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)


class EvaluationRun(Base):
    """Persistent research evaluation run comparing responder modes and Cowrie baseline."""

    __tablename__ = "evaluation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    dataset_name: Mapped[str] = mapped_column(String(128), nullable=False)
    dataset_version: Mapped[str] = mapped_column(String(32), nullable=False)
    scenario_file: Mapped[str] = mapped_column(String(128), nullable=False)
    target_mode: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued", index=True)
    progress_percent: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    total_commands: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed_commands: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    model_name: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    model_revision: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    hardware_info_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    config_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    avg_latency_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    p95_latency_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    state_consistency_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    validation_success_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    fallback_rate: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    avg_interaction_depth: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    avg_session_duration_ms: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    event_capture_completeness: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    peak_rss_mb: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    reply_realism_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    realism_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
