"""Research evaluation service comparing responder modes and isolated Cowrie baseline."""

import asyncio
import json
import math
import os
import platform
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import psutil
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppException
from app.core.sanitization import serialize_bounded_json
from app.db.models import EvaluationRun, SyncQueueItem
from app.db.session import SessionLocal
from app.modules.ai_engine.schemas import AiRespondRequest
from app.modules.ai_engine.worker import ai_worker
from app.modules.evaluation.schemas import (
    EvaluationRunData,
    EvaluationScenarioSummary,
    EvaluationStartRequest,
    RealismReviewRequest,
)
from app.modules.events.schemas import EventIngestRequest, FallbackMetadata, ValidationMetadata
from app.modules.events.service import ingest_event
from app.modules.sessions.schemas import SessionCloseIngestRequest, SessionCreateIngestRequest
from app.modules.sessions.service import ingest_session_close, ingest_session_start

# Reuse StateValidator & RuleBasedResponder from preserved ssh honeypot package
from honeypot.decoys.ssh.responder import RuleBasedResponder  # noqa: E402
from honeypot.decoys.ssh.validator import StateValidator  # noqa: E402


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def compute_percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    sorted_vals = sorted(values)
    if len(sorted_vals) == 1:
        return float(sorted_vals[0])
    rank = (pct / 100.0) * (len(sorted_vals) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return float(sorted_vals[low])
    weight = rank - low
    return float(sorted_vals[low] * (1.0 - weight) + sorted_vals[high] * weight)


def _collect_hardware_info() -> Dict[str, Any]:
    vm = psutil.virtual_memory()
    cuda_available = False
    try:
        import torch

        cuda_available = bool(torch.cuda.is_available())
    except Exception:
        cuda_available = False

    return {
        "platform": platform.platform(),
        "python_version": platform.python_version(),
        "logical_cores": psutil.cpu_count(logical=True),
        "total_ram_mb": round(vm.total / (1024 * 1024), 2),
        "cuda_available": cuda_available,
    }


def _resolve_approved_scenario_path(scenario_file: str, settings: Settings) -> Path:
    scenarios_dir = (settings.evaluation_dir / "scenarios").resolve()
    candidate = (scenarios_dir / scenario_file).resolve()
    try:
        candidate.relative_to(scenarios_dir)
    except ValueError as exc:
        raise AppException(
            code="INVALID_SCENARIO_PATH",
            message="Scenario file must reside inside honeypot/evaluation/scenarios/",
            status_code=status.HTTP_400_BAD_REQUEST,
        ) from exc

    if not candidate.is_file() or candidate.suffix.lower() != ".json":
        raise AppException(
            code="SCENARIO_NOT_FOUND",
            message=f"Approved scenario '{scenario_file}' not found",
            status_code=status.HTTP_404_NOT_FOUND,
        )
    return candidate


def list_approved_scenarios(settings: Settings) -> List[EvaluationScenarioSummary]:
    scenarios_dir = settings.evaluation_dir / "scenarios"
    if not scenarios_dir.is_dir():
        return []
    summaries: List[EvaluationScenarioSummary] = []
    for path in sorted(scenarios_dir.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            scenarios = data.get("scenarios") or []
            total_cmds = sum(len(s.get("commands") or []) for s in scenarios)
            summaries.append(
                EvaluationScenarioSummary(
                    filename=path.name,
                    dataset_name=str(data.get("datasetName", path.stem)),
                    dataset_version=str(data.get("datasetVersion", "1.0")),
                    description=str(data.get("description", "")),
                    scenario_count=len(scenarios),
                    total_commands=total_cmds,
                )
            )
        except Exception:
            continue
    return summaries


def _to_run_data(row: EvaluationRun) -> EvaluationRunData:
    hw = json.loads(row.hardware_info_json) if row.hardware_info_json else None
    cfg = json.loads(row.config_json) if row.config_json else None
    return EvaluationRunData(
        run_id=row.run_id,
        dataset_name=row.dataset_name,
        dataset_version=row.dataset_version,
        scenario_file=row.scenario_file,
        target_mode=row.target_mode,
        status=row.status,
        progress_percent=row.progress_percent,
        total_commands=row.total_commands,
        completed_commands=row.completed_commands,
        model_name=row.model_name,
        model_revision=row.model_revision,
        hardware_info=hw,
        config=cfg,
        avg_latency_ms=row.avg_latency_ms,
        p95_latency_ms=row.p95_latency_ms,
        state_consistency_rate=row.state_consistency_rate,
        validation_success_rate=row.validation_success_rate,
        fallback_rate=row.fallback_rate,
        avg_interaction_depth=row.avg_interaction_depth,
        avg_session_duration_ms=row.avg_session_duration_ms,
        event_capture_completeness=row.event_capture_completeness,
        peak_rss_mb=row.peak_rss_mb,
        reply_realism_score=row.reply_realism_score,
        realism_notes=row.realism_notes,
        reviewed_by=row.reviewed_by,
        reviewed_at=row.reviewed_at,
        error_message=row.error_message,
        started_at=row.started_at,
        completed_at=row.completed_at,
        created_at=row.created_at,
    )


class EvaluationManager:
    """Manages persistent research evaluation runs, cancellation, metrics, and realism reviews."""

    def __init__(self) -> None:
        self._active_tasks: Dict[str, asyncio.Task] = {}
        self._cancel_flags: Dict[str, bool] = {}

    async def _run_cowrie_command_session(
        self,
        commands: List[str],
        username: str,
        settings: Settings,
    ) -> List[Dict[str, Any]]:
        """Execute a scenario against the isolated Cowrie baseline container via SSH."""
        try:
            import asyncssh
        except ImportError as exc:
            raise RuntimeError("asyncssh is required for cowrie_baseline evaluation") from exc

        results: List[Dict[str, Any]] = []
        oracle = RuleBasedResponder(username=username)
        async with asyncssh.connect(
            settings.cowrie_host,
            port=settings.cowrie_port,
            username=username,
            password=settings.cowrie_password,
            known_hosts=None,
            connect_timeout=settings.cowrie_command_timeout_seconds,
        ) as conn:
            for cmd in commands:
                rule_out, rule_code, _ = oracle._run_rule_based(cmd)
                t0 = time.perf_counter()
                proc = await asyncio.wait_for(
                    conn.run(cmd, check=False),
                    timeout=settings.cowrie_command_timeout_seconds,
                )
                latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
                out = proc.stdout or proc.stderr or ""
                val = StateValidator.validate(
                    command=cmd,
                    generated_output=out,
                    rule_output=rule_out,
                    rule_code=rule_code,
                    username=username,
                    fs=oracle.fs,
                )
                results.append(
                    {
                        "command": cmd,
                        "output": out,
                        "latency_ms": latency_ms,
                        "working_directory": oracle.fs.cwd,
                        "consistent": bool(val.valid) if val.checked else True,
                        "validation_checked": val.checked,
                        "validation_valid": val.valid,
                        "validation_status": val.status,
                        "contradiction_detected": val.contradiction_detected,
                        "fallback_triggered": False,
                    }
                )
        return results

    async def execute_run(self, run_id: str, settings: Settings) -> None:
        """Execute all scenarios in an evaluation run and persist metrics."""
        with SessionLocal() as db:
            run = db.execute(
                select(EvaluationRun).where(EvaluationRun.run_id == run_id)
            ).scalar_one_or_none()
            if run is None:
                return

            scenario_path = _resolve_approved_scenario_path(run.scenario_file, settings)
            dataset = json.loads(scenario_path.read_text(encoding="utf-8"))
            scenarios = dataset.get("scenarios") or []

            run.status = "running"
            run.started_at = utc_now()
            db.commit()

            latencies: List[float] = []
            consistent_flags: List[bool] = []
            validation_flags: List[bool] = []
            fallback_flags: List[bool] = []
            session_depths: List[int] = []
            session_durations_ms: List[float] = []
            captured_events = 0
            proc = psutil.Process(os.getpid())
            peak_rss = proc.memory_info().rss / (1024 * 1024)

            try:
                for sc in scenarios:
                    if self._cancel_flags.get(run_id):
                        run.status = "cancelled"
                        run.completed_at = utc_now()
                        db.commit()
                        return

                    sc_id = str(sc.get("id", "scenario"))
                    username = str(sc.get("username", "root"))
                    commands: List[str] = list(sc.get("commands") or [])
                    session_id = f"{run.run_id}-{sc_id}"
                    decoy_id = (
                        "cowrie-baseline"
                        if run.target_mode == "cowrie_baseline"
                        else f"eval-ssh-{run.target_mode}"
                    )

                    ingest_session_start(
                        db,
                        SessionCreateIngestRequest(
                            sessionId=session_id,
                            decoyId=decoy_id,
                            serviceType="ssh",
                            sourceIp="127.0.0.1",
                            sourcePort=0,
                            sourceKind="evaluation",
                            responderModeUsed=run.target_mode,
                            metadata={"run_id": run.run_id, "scenario_id": sc_id, "username": username},
                        ),
                        settings,
                    )
                    sess_start_perf = time.perf_counter()

                    if run.target_mode == "cowrie_baseline":
                        cowrie_results = await self._run_cowrie_command_session(
                            commands, username, settings
                        )
                        for idx, item in enumerate(cowrie_results, start=1):
                            latencies.append(item["latency_ms"])
                            consistent_flags.append(item["consistent"])
                            if item["validation_checked"]:
                                validation_flags.append(bool(item["validation_valid"]))
                            fallback_flags.append(False)

                            ingest_event(
                                db,
                                session_id,
                                decoy_id,
                                EventIngestRequest(
                                    eventId=f"{session_id}-evt-{idx}",
                                    sequenceNumber=idx,
                                    serviceType="ssh",
                                    sourceIp="127.0.0.1",
                                    sourceKind="evaluation",
                                    responderMode="cowrie_baseline",
                                    finalResponse=item["output"],
                                    latencyMs=item["latency_ms"],
                                    validation=ValidationMetadata(
                                        checked=item["validation_checked"],
                                        valid=item["validation_valid"],
                                        status=item["validation_status"],
                                        contradictionDetected=item["contradiction_detected"],
                                    ),
                                    fallback=FallbackMetadata(triggered=False),
                                    ssh={"command": item["command"], "terminalOutput": item["output"]},
                                ),
                                settings,
                            )
                            captured_events += 1
                            run.completed_commands += 1
                            run.progress_percent = round(
                                (run.completed_commands / max(1, run.total_commands)) * 100.0, 2
                            )
                            db.commit()
                    else:
                        oracle = RuleBasedResponder(username=username)
                        for idx, cmd in enumerate(commands, start=1):
                            if self._cancel_flags.get(run_id):
                                run.status = "cancelled"
                                run.completed_at = utc_now()
                                db.commit()
                                return

                            rule_out, rule_code, _ = oracle._run_rule_based(cmd)
                            resp = await ai_worker.respond_ssh(
                                AiRespondRequest(
                                    session_id=session_id,
                                    username=username,
                                    command=cmd,
                                    responder_mode=run.target_mode,
                                )
                            )

                            # Measure state consistency against oracle for research comparison
                            post_val = StateValidator.validate(
                                command=cmd,
                                generated_output=resp.output,
                                rule_output=rule_out,
                                rule_code=rule_code,
                                username=username,
                                fs=oracle.fs,
                            )
                            is_consistent = bool(post_val.valid) if post_val.checked else True

                            latencies.append(resp.latency_ms)
                            consistent_flags.append(is_consistent)
                            if resp.validation_checked:
                                validation_flags.append(bool(resp.validation_valid))
                            fallback_flags.append(resp.fallback_triggered)

                            ingest_event(
                                db,
                                session_id,
                                decoy_id,
                                EventIngestRequest(
                                    eventId=f"{session_id}-evt-{idx}",
                                    sequenceNumber=idx,
                                    serviceType="ssh",
                                    sourceIp="127.0.0.1",
                                    sourceKind="evaluation",
                                    responderMode=resp.responder_mode,
                                    modelName=resp.model_name,
                                    modelRevision=resp.model_revision,
                                    generatedResponse=resp.output,
                                    expectedOutcome=rule_out,
                                    finalResponse=resp.output,
                                    latencyMs=resp.latency_ms,
                                    validation=ValidationMetadata(
                                        checked=resp.validation_checked,
                                        valid=resp.validation_valid,
                                        status=resp.validation_status,
                                        failureReason=resp.validation_failure_reason,
                                        contradictionDetected=resp.contradiction_detected,
                                    ),
                                    fallback=FallbackMetadata(
                                        triggered=resp.fallback_triggered,
                                        reason=resp.fallback_reason,
                                        fallbackMode=resp.fallback_mode,
                                    ),
                                    ssh={
                                        "command": cmd,
                                        "workingDirectory": resp.working_directory,
                                        "exitCode": resp.exit_code,
                                        "terminalOutput": resp.output,
                                    },
                                ),
                                settings,
                            )
                            captured_events += 1
                            run.completed_commands += 1
                            run.progress_percent = round(
                                (run.completed_commands / max(1, run.total_commands)) * 100.0, 2
                            )
                            rss_now = proc.memory_info().rss / (1024 * 1024)
                            if rss_now > peak_rss:
                                peak_rss = rss_now
                            db.commit()

                    session_depths.append(len(commands))
                    session_durations_ms.append(
                        round((time.perf_counter() - sess_start_perf) * 1000.0, 2)
                    )
                    ingest_session_close(
                        db,
                        session_id,
                        SessionCloseIngestRequest(status="closed"),
                        settings,
                    )

                run.status = "completed"
                run.progress_percent = 100.0
                run.avg_latency_ms = round(sum(latencies) / len(latencies), 2) if latencies else 0.0
                run.p95_latency_ms = round(compute_percentile(latencies, 95.0), 2)
                run.state_consistency_rate = (
                    round(sum(1 for c in consistent_flags if c) / len(consistent_flags), 4)
                    if consistent_flags
                    else 1.0
                )
                run.validation_success_rate = (
                    round(sum(1 for v in validation_flags if v) / len(validation_flags), 4)
                    if validation_flags
                    else None
                )
                run.fallback_rate = (
                    round(sum(1 for f in fallback_flags if f) / len(fallback_flags), 4)
                    if fallback_flags
                    else 0.0
                )
                run.avg_interaction_depth = (
                    round(sum(session_depths) / len(session_depths), 2) if session_depths else 0.0
                )
                run.avg_session_duration_ms = (
                    round(sum(session_durations_ms) / len(session_durations_ms), 2)
                    if session_durations_ms
                    else 0.0
                )
                run.event_capture_completeness = (
                    round(captured_events / max(1, run.total_commands), 4)
                )
                run.peak_rss_mb = round(peak_rss, 2)
                run.completed_at = utc_now()

                # Enqueue evaluation summary in SOC outbox
                db.add(
                    SyncQueueItem(
                        entity_type="evaluation_run",
                        entity_id=run.run_id,
                        operation="upsert",
                        payload_json=serialize_bounded_json(
                            _to_run_data(run).model_dump(mode="json"),
                            max_bytes=settings.event_max_payload_bytes,
                            max_chars=settings.event_max_field_chars,
                        ),
                        status="pending",
                    )
                )
                db.commit()
            except Exception as exc:
                run.status = "failed"
                run.error_message = f"{type(exc).__name__}: {exc}"
                run.completed_at = utc_now()
                db.commit()
            finally:
                self._active_tasks.pop(run_id, None)
                self._cancel_flags.pop(run_id, None)

    async def start_run(
        self,
        db: Session,
        payload: EvaluationStartRequest,
        settings: Settings,
    ) -> EvaluationRunData:
        scenario_path = _resolve_approved_scenario_path(payload.scenario_file, settings)
        dataset = json.loads(scenario_path.read_text(encoding="utf-8"))
        scenarios = dataset.get("scenarios") or []
        total_commands = sum(len(s.get("commands") or []) for s in scenarios)
        if total_commands == 0:
            raise AppException(
                code="EMPTY_SCENARIO",
                message="Selected scenario file contains no commands",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        run_id = f"eval-{uuid.uuid4().hex[:10]}"
        is_llm = payload.target_mode in ("llm_no_validation", "llm_with_validation")
        run = EvaluationRun(
            run_id=run_id,
            dataset_name=str(dataset.get("datasetName", scenario_path.stem)),
            dataset_version=str(dataset.get("datasetVersion", "1.0")),
            scenario_file=scenario_path.name,
            target_mode=payload.target_mode,
            status="queued",
            progress_percent=0.0,
            total_commands=total_commands,
            completed_commands=0,
            model_name=ai_worker.model_id if is_llm else None,
            model_revision=ai_worker.revision if is_llm else None,
            hardware_info_json=json.dumps(_collect_hardware_info()),
            config_json=json.dumps(
                {
                    "target_mode": payload.target_mode,
                    "local_files_only": ai_worker.local_files_only if is_llm else None,
                    "model_loaded": ai_worker.is_loaded if is_llm else None,
                }
            ),
        )
        db.add(run)
        db.commit()
        db.refresh(run)

        if payload.run_sync:
            await self.execute_run(run_id, settings)
            db.expire_all()
            updated = db.execute(
                select(EvaluationRun).where(EvaluationRun.run_id == run_id)
            ).scalar_one()
            return _to_run_data(updated)

        task = asyncio.create_task(self.execute_run(run_id, settings))
        self._active_tasks[run_id] = task
        return _to_run_data(run)

    def cancel_run(self, db: Session, run_id: str) -> EvaluationRunData:
        run = db.execute(
            select(EvaluationRun).where(EvaluationRun.run_id == run_id)
        ).scalar_one_or_none()
        if run is None:
            raise AppException(
                code="EVALUATION_RUN_NOT_FOUND",
                message=f"Evaluation run '{run_id}' not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        if run.status in ("queued", "running"):
            self._cancel_flags[run_id] = True
            run.status = "cancelled"
            run.completed_at = utc_now()
            db.commit()
            db.refresh(run)
        return _to_run_data(run)

    def submit_realism_review(
        self,
        db: Session,
        run_id: str,
        payload: RealismReviewRequest,
        settings: Settings,
    ) -> EvaluationRunData:
        run = db.execute(
            select(EvaluationRun).where(EvaluationRun.run_id == run_id)
        ).scalar_one_or_none()
        if run is None:
            raise AppException(
                code="EVALUATION_RUN_NOT_FOUND",
                message=f"Evaluation run '{run_id}' not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )

        run.reply_realism_score = payload.reply_realism_score
        run.realism_notes = payload.realism_notes
        run.reviewed_by = payload.reviewed_by
        run.reviewed_at = utc_now()

        db.add(
            SyncQueueItem(
                entity_type="evaluation_realism_review",
                entity_id=run.run_id,
                operation="upsert",
                payload_json=serialize_bounded_json(
                    {
                        "run_id": run.run_id,
                        "reply_realism_score": run.reply_realism_score,
                        "realism_notes": run.realism_notes,
                        "reviewed_by": run.reviewed_by,
                        "reviewed_at": run.reviewed_at.isoformat(),
                    },
                    max_bytes=settings.event_max_payload_bytes,
                    max_chars=settings.event_max_field_chars,
                ),
                status="pending",
            )
        )
        db.commit()
        db.refresh(run)
        return _to_run_data(run)

    def list_runs(self, db: Session, limit: int = 50) -> List[EvaluationRunData]:
        rows = db.scalars(
            select(EvaluationRun).order_by(EvaluationRun.created_at.desc()).limit(limit)
        ).all()
        return [_to_run_data(r) for r in rows]

    def get_run(self, db: Session, run_id: str) -> EvaluationRunData:
        row = db.execute(
            select(EvaluationRun).where(EvaluationRun.run_id == run_id)
        ).scalar_one_or_none()
        if row is None:
            raise AppException(
                code="EVALUATION_RUN_NOT_FOUND",
                message=f"Evaluation run '{run_id}' not found",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return _to_run_data(row)


evaluation_manager = EvaluationManager()
