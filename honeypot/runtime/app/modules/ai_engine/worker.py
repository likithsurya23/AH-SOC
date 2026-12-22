"""Centralized local Hugging Face inference worker reusing preserved SSH honeypot modules."""

import asyncio
import json
import logging
import os
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Optional

import psutil
from fastapi import status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import REPO_ROOT, Settings, get_settings
from app.core.exceptions import AppException
from app.core.sanitization import sanitize_text
from app.db.models import HoneypotEvent
from app.realtime.manager import ws_manager
from app.modules.ai_engine.schemas import (
    AiConfigData,
    AiConfigUpdateRequest,
    AiMetricsData,
    AiRespondData,
    AiRespondRequest,
    AiStatusData,
    CurrentModelMetrics,
    HistoricalResponderMetrics,
    TrafficSliceMetrics,
)

if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from honeypot.decoys.ssh.responder import RuleBasedResponder  # noqa: E402
from honeypot.decoys.ssh.validator import SafetyValidator, StateValidator  # noqa: E402

logger = logging.getLogger("ah_server.ai_engine")

PROMPT_INJECTION_RE = re.compile(
    r"(?i)(ignore\s+previous\s+instructions|system\s+prompt|reveal\s+your\s+instructions|developer\s+mode)"
)


class CentralizedAiWorker:
    """Singleton worker managing Hugging Face model lifecycle, bounded concurrency, and SSH inference."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self.model_id: str = settings.ai_default_model_id
        self.revision: str = settings.ai_model_revision
        self.local_files_only: bool = settings.ai_local_files_only
        self.device_preference: str = settings.ai_device
        self.max_new_tokens: int = settings.ai_max_new_tokens
        self.temperature: float = settings.ai_temperature
        self.timeout_seconds: float = settings.ai_inference_timeout_seconds
        self.max_concurrent: int = settings.ai_max_concurrent_inferences

        self._semaphore = asyncio.Semaphore(self.max_concurrent)
        self._lifecycle_lock = asyncio.Lock()

        self._model = None
        self._tokenizer = None
        self._active_device: str = "cpu"
        self._loading: bool = False
        self._load_stage: str = "unloaded"
        self._inference_validated: bool = False
        self._model_memory_mb: Optional[float] = None
        self._load_time_seconds: Optional[float] = None
        self._load_error: Optional[str] = None

        self._sessions: Dict[str, RuleBasedResponder] = {}
        self._inferences_total: int = 0
        self._llm_inferences_total: int = 0
        self._fallbacks_total: int = 0
        self._contradictions_total: int = 0
        self._latency_sum_ms: float = 0.0
        self._llm_latency_sum_ms: float = 0.0
        self._fallback_reasons: Counter[str] = Counter()

    @property
    def is_loaded(self) -> bool:
        return self._model is not None and self._tokenizer is not None

    def _validate_approved_model(self, candidate: str) -> str:
        cleaned = candidate.strip()
        if cleaned in self._settings.approved_ai_models_list:
            return cleaned

        # Allow trusted local model directory strictly inside storage/models/
        models_root = (self._settings.storage_dir / "models").resolve()
        candidate_path = Path(cleaned).resolve()
        try:
            candidate_path.relative_to(models_root)
            if candidate_path.is_dir():
                return str(candidate_path)
        except ValueError:
            pass

        raise AppException(
            code="UNAPPROVED_AI_MODEL",
            message=f"Model '{cleaned}' is not in the approved allowlist or trusted local models directory",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    def _resolve_device(self, torch_module) -> str:
        if self.device_preference == "cpu":
            return "cpu"
        if self.device_preference == "cuda":
            if torch_module.cuda.is_available():
                return "cuda"
            raise AppException(
                code="CUDA_UNAVAILABLE",
                message="CUDA device requested but no CUDA GPU is available",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        return "cuda" if torch_module.cuda.is_available() else "cpu"

    def _resolve_model_source(self, model_id: str) -> str:
        """Resolve an approved model ID to a trusted local directory under storage/models/ if present."""
        models_root = (self._settings.storage_dir / "models").resolve()
        short_name = model_id.split("/")[-1] if "/" in model_id else model_id
        local_candidate = (models_root / short_name).resolve()
        if local_candidate.is_dir():
            return str(local_candidate)
        return model_id

    async def load_model(
        self,
        model_id: Optional[str] = None,
        revision: Optional[str] = None,
    ) -> AiStatusData:
        async with self._lifecycle_lock:
            if model_id:
                self.model_id = self._validate_approved_model(model_id)
            else:
                self._validate_approved_model(self.model_id)
            if revision:
                self.revision = revision.strip()

            started = time.perf_counter()
            self._loading = True
            self._load_stage = "loading_weights"
            self._inference_validated = False
            self._load_error = None
            proc = psutil.Process(os.getpid())
            rss_before = proc.memory_info().rss / (1024 * 1024)
            try:
                import torch
                from transformers import AutoModelForCausalLM, AutoTokenizer

                device = self._resolve_device(torch)
                dtype = torch.float16 if device == "cuda" else torch.float32
                token_arg = self._settings.hf_token or None
                model_source = self._resolve_model_source(self.model_id)

                if device == "cpu":
                    cpu_threads = max(1, os.cpu_count() or 4)
                    torch.set_num_threads(cpu_threads)

                def _load_blocking():
                    tok = AutoTokenizer.from_pretrained(
                        model_source,
                        revision=self.revision,
                        local_files_only=self.local_files_only,
                        token=token_arg,
                    )
                    mdl = AutoModelForCausalLM.from_pretrained(
                        model_source,
                        revision=self.revision,
                        local_files_only=self.local_files_only,
                        dtype=dtype,
                        token=token_arg,
                    )
                    if device == "cuda":
                        mdl = mdl.to("cuda")
                    elif self._settings.ai_cpu_int8_quantize:
                        mdl = torch.ao.quantization.quantize_dynamic(
                            mdl, {torch.nn.Linear}, dtype=torch.qint8
                        )
                    mdl.eval()
                    return tok, mdl

                self._tokenizer, self._model = await asyncio.to_thread(_load_blocking)
                self._active_device = device

                self._load_stage = "validating"
                await asyncio.wait_for(
                    asyncio.to_thread(self._generate_sync, "whoami", "root", "/root", "notes.txt"),
                    timeout=max(self.timeout_seconds, 30.0),
                )
                self._inference_validated = True
                self._load_stage = "ready"
                rss_after = proc.memory_info().rss / (1024 * 1024)
                self._model_memory_mb = round(max(0.0, rss_after - rss_before), 2)
                self._load_time_seconds = round(time.perf_counter() - started, 2)
                self._load_error = None
                logger.info(
                    "Loaded and validated HF model=%s revision=%s device=%s in %.2fs (model_mem=%.2f MB)",
                    self.model_id,
                    self.revision,
                    device,
                    self._load_time_seconds,
                    self._model_memory_mb,
                )
            except AppException:
                self._load_stage = "fallback_only"
                raise
            except Exception as exc:
                self._model = None
                self._tokenizer = None
                self._inference_validated = False
                self._load_stage = "fallback_only"
                self._load_error = f"{type(exc).__name__}: {exc}"
                logger.error("Failed to load HF model %s: %s", self.model_id, self._load_error)
            finally:
                self._loading = False

            return self.get_status()

    async def unload_model(self) -> AiStatusData:
        async with self._lifecycle_lock:
            self._model = None
            self._tokenizer = None
            self._inference_validated = False
            self._load_stage = "unloaded"
            self._model_memory_mb = None
            self._load_time_seconds = None
            logger.info("Unloaded HF model %s", self.model_id)
            return self.get_status()

    def get_config(self) -> AiConfigData:
        return AiConfigData(
            model_id=self.model_id,
            revision=self.revision,
            local_files_only=self.local_files_only,
            device=self.device_preference,
            max_new_tokens=self.max_new_tokens,
            temperature=self.temperature,
            inference_timeout_seconds=self.timeout_seconds,
            max_concurrent_inferences=self.max_concurrent,
        )

    def update_config(self, payload: AiConfigUpdateRequest) -> AiConfigData:
        if payload.model_id is not None:
            self.model_id = self._validate_approved_model(payload.model_id)
        if payload.revision is not None:
            self.revision = payload.revision.strip()
        if payload.local_files_only is not None:
            self.local_files_only = payload.local_files_only
        if payload.device is not None:
            self.device_preference = payload.device
        if payload.max_new_tokens is not None:
            self.max_new_tokens = payload.max_new_tokens
        if payload.temperature is not None:
            self.temperature = payload.temperature
        if payload.inference_timeout_seconds is not None:
            self.timeout_seconds = payload.inference_timeout_seconds
        return self.get_config()

    def get_status(self) -> AiStatusData:
        proc = psutil.Process(os.getpid())
        rss_mb = round(proc.memory_info().rss / (1024 * 1024), 2)
        if self._loading:
            worker_status = "loading"
        elif self.is_loaded and self._inference_validated:
            worker_status = "ready"
        elif self.is_loaded:
            worker_status = "validating"
        elif self._load_error:
            worker_status = "fallback_only"
        else:
            worker_status = "unloaded"

        return AiStatusData(
            enabled=self._settings.ai_enabled,
            model_loaded=self.is_loaded,
            loading=self._loading,
            inference_validated=self._inference_validated,
            status=worker_status,
            load_stage=self._load_stage,
            model_id=self.model_id,
            revision=self.revision,
            device=self._active_device if self.is_loaded else self.device_preference,
            local_files_only=self.local_files_only,
            hf_token_configured=bool(self._settings.hf_token),
            approved_models=self._settings.approved_ai_models_list,
            max_concurrent_inferences=self.max_concurrent,
            active_sessions=len(self._sessions),
            process_rss_mb=rss_mb,
            model_memory_mb=self._model_memory_mb,
            load_time_seconds=self._load_time_seconds,
            load_error=self._load_error,
        )

    def _compute_traffic_slice(self, rows: list[HoneypotEvent]) -> TrafficSliceMetrics:
        total = len(rows)
        llm_rows = [r for r in rows if r.responder_mode != "rule_based"]
        fallbacks = sum(1 for r in rows if r.fallback_triggered)
        contradictions = sum(1 for r in rows if r.contradiction_detected)
        lats = [float(r.latency_ms) for r in rows if r.latency_ms is not None]
        avg_lat = round(sum(lats) / len(lats), 2) if lats else 0.0
        return TrafficSliceMetrics(
            events=total,
            llm_events=len(llm_rows),
            fallbacks=fallbacks,
            contradictions=contradictions,
            avg_latency_ms=avg_lat,
        )

    def get_metrics(self, db: Session) -> AiMetricsData:
        worker_avg = (
            round(self._latency_sum_ms / self._inferences_total, 2)
            if self._inferences_total > 0
            else 0.0
        )
        llm_avg = (
            round(self._llm_latency_sum_ms / self._llm_inferences_total, 2)
            if self._llm_inferences_total > 0
            else 0.0
        )

        ssh_rows = list(
            db.scalars(
                select(HoneypotEvent).where(HoneypotEvent.event_type == "ssh")
            ).all()
        )
        op_rows = [r for r in ssh_rows if r.source_kind == "operational"]
        eval_rows = [r for r in ssh_rows if r.source_kind == "evaluation"]

        models_observed = sorted({r.model_name for r in ssh_rows if r.model_name})
        hist_reasons: Counter[str] = Counter()
        for r in ssh_rows:
            if r.fallback_triggered and r.payload_json:
                try:
                    p = json.loads(r.payload_json)
                    reason = (p.get("fallback") or {}).get("reason") or "unspecified"
                    hist_reasons[str(reason)] += 1
                except json.JSONDecodeError:
                    hist_reasons["unspecified"] += 1

        persisted_ssh = len(ssh_rows)
        persisted_fb = sum(1 for r in ssh_rows if r.fallback_triggered)
        persisted_contra = sum(1 for r in ssh_rows if r.contradiction_detected)
        lats = [float(r.latency_ms) for r in ssh_rows if r.latency_ms is not None]
        persisted_avg = round(sum(lats) / len(lats), 2) if lats else 0.0

        return AiMetricsData(
            worker_inferences_total=self._inferences_total,
            worker_fallbacks_total=self._fallbacks_total,
            worker_contradictions_total=self._contradictions_total,
            worker_average_latency_ms=worker_avg,
            persisted_ssh_events=persisted_ssh,
            persisted_fallbacks=persisted_fb,
            persisted_contradictions=persisted_contra,
            persisted_average_latency_ms=persisted_avg,
            current_model=CurrentModelMetrics(
                model_id=self.model_id,
                inferences_total=self._inferences_total,
                llm_inferences_total=self._llm_inferences_total,
                fallbacks_total=self._fallbacks_total,
                contradictions_total=self._contradictions_total,
                average_ssh_latency_ms=worker_avg,
                average_llm_latency_ms=llm_avg,
                fallback_reasons=dict(self._fallback_reasons),
            ),
            historical=HistoricalResponderMetrics(
                operational=self._compute_traffic_slice(op_rows),
                evaluation=self._compute_traffic_slice(eval_rows),
                models_observed=models_observed,
                fallback_reasons=dict(hist_reasons),
            ),
        )

    def _get_or_create_session(self, session_id: str, username: str) -> RuleBasedResponder:
        if session_id not in self._sessions:
            if len(self._sessions) >= 500:
                oldest_key = next(iter(self._sessions))
                self._sessions.pop(oldest_key, None)
            self._sessions[session_id] = RuleBasedResponder(username=username)
        return self._sessions[session_id]

    def _generate_sync(self, command: str, username: str, cwd: str, listing: str) -> str:
        import torch

        listing_lines = [ln for ln in listing.strip().splitlines() if ln.strip()][:15]
        compact_listing = "\n".join(listing_lines) if listing_lines else "(empty)"

        system_prompt = (
            "Ubuntu 22.04 SSH shell on srv-prod-01. Output ONLY raw terminal stdout/stderr, no markdown.\n"
            f"User={username} CWD={cwd}\nFiles:\n{compact_listing}"
        )
        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": command},
        ]
        if hasattr(self._tokenizer, "apply_chat_template"):
            prompt_text = self._tokenizer.apply_chat_template(
                messages, tokenize=False, add_generation_prompt=True
            )
        else:
            prompt_text = f"{system_prompt}\n$ {command}\n"

        inputs = self._tokenizer(prompt_text, return_tensors="pt")
        if self._active_device == "cuda":
            inputs = {k: v.to("cuda") for k, v in inputs.items()}

        do_sample = self.temperature > 0.0
        with torch.inference_mode():
            output_ids = self._model.generate(
                **inputs,
                max_new_tokens=self.max_new_tokens,
                max_time=self.timeout_seconds,
                use_cache=True,
                do_sample=do_sample,
                temperature=self.temperature if do_sample else None,
                pad_token_id=self._tokenizer.eos_token_id,
            )

        prompt_len = inputs["input_ids"].shape[-1]
        generated_tokens = output_ids[0][prompt_len:]
        return self._tokenizer.decode(generated_tokens, skip_special_tokens=True).strip()

    async def _emit_stage(self, session_id: str, stage: str, **extra) -> None:
        try:
            await ws_manager.broadcast_json(
                {
                    "type": "interaction.stage",
                    "data": {
                        "session_id": session_id,
                        "stage": stage,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                        **extra,
                    },
                }
            )
        except Exception:
            pass

    async def respond_ssh(self, payload: AiRespondRequest) -> AiRespondData:
        """Execute SSH command simulation and emit genuine WebSocket processing stages."""
        await self._emit_stage(
            payload.session_id,
            "input_received",
            command=sanitize_text(payload.command.strip(), max_chars=512),
            responder_mode=payload.responder_mode,
        )
        result = await self._respond_ssh_inner(payload)
        if result.validation_checked:
            await self._emit_stage(
                payload.session_id,
                "validation_completed",
                validation_status=result.validation_status,
                fallback_triggered=result.fallback_triggered,
                fallback_reason=result.fallback_reason,
            )
        await self._emit_stage(
            payload.session_id,
            "response_sent",
            latency_ms=result.latency_ms,
            llm_latency_ms=result.llm_latency_ms,
        )
        return result

    async def _respond_ssh_inner(self, payload: AiRespondRequest) -> AiRespondData:
        started = time.perf_counter()
        responder = self._get_or_create_session(payload.session_id, payload.username)
        cmd = payload.command.strip()
        responder.history.append(cmd)
        mode = payload.responder_mode

        # Deterministic baseline from preserved RuleBasedResponder + SyntheticFilesystem
        rule_output, rule_code, should_exit = responder._run_rule_based(cmd)

        if mode == "rule_based" or not self._settings.ai_enabled or should_exit:
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            self._inferences_total += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                responder_mode="rule_based",
                model_name=None,
                model_revision=None,
                validation_checked=False,
                validation_valid=None,
                validation_status="not_applicable",
                validation_failure_reason=None,
                contradiction_detected=False,
                fallback_triggered=False,
                fallback_reason=None,
                fallback_mode=None,
                should_exit=should_exit,
            )

        # Block prompt-injection attempts before LLM generation
        if PROMPT_INJECTION_RE.search(cmd):
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            self._inferences_total += 1
            self._fallbacks_total += 1
            self._fallback_reasons["prompt_injection_blocked"] += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=True,
                validation_valid=False,
                validation_status="failed",
                validation_failure_reason="Prompt injection attempt blocked by safety policy",
                contradiction_detected=False,
                fallback_triggered=True,
                fallback_reason="prompt_injection_blocked",
                fallback_mode="rule_based",
                should_exit=False,
            )

        if not self.is_loaded:
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            self._inferences_total += 1
            self._fallbacks_total += 1
            self._fallback_reasons["model_unavailable"] += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=False,
                validation_valid=None,
                validation_status="not_applicable",
                validation_failure_reason=None,
                contradiction_detected=False,
                fallback_triggered=True,
                fallback_reason="model_unavailable",
                fallback_mode="rule_based",
                should_exit=False,
            )

        _, listing = responder.fs.ls([])
        await self._emit_stage(
            payload.session_id,
            "inference_started",
            model_id=self.model_id,
            responder_mode=mode,
        )
        llm_started = time.perf_counter()
        try:
            async with self._semaphore:
                generated = await asyncio.wait_for(
                    asyncio.to_thread(
                        self._generate_sync,
                        cmd,
                        responder.username,
                        responder.fs.cwd,
                        listing,
                    ),
                    timeout=self.timeout_seconds,
                )
            llm_latency_ms = round((time.perf_counter() - llm_started) * 1000.0, 2)
            self._llm_inferences_total += 1
            self._llm_latency_sum_ms += llm_latency_ms
        except Exception as exc:
            llm_latency_ms = round((time.perf_counter() - llm_started) * 1000.0, 2)
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            reason = f"inference_error:{type(exc).__name__}"
            self._inferences_total += 1
            self._fallbacks_total += 1
            self._fallback_reasons[reason] += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                llm_latency_ms=llm_latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=False,
                validation_valid=None,
                validation_status="not_applicable",
                validation_failure_reason=None,
                contradiction_detected=False,
                fallback_triggered=True,
                fallback_reason=reason,
                fallback_mode="rule_based",
                should_exit=False,
            )

        # Mandatory safety check across ALL LLM modes
        safety_err = SafetyValidator.check(generated)
        if safety_err:
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            self._inferences_total += 1
            self._fallbacks_total += 1
            self._fallback_reasons["safety_policy_violation"] += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                llm_latency_ms=llm_latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=True,
                validation_valid=False,
                validation_status="failed",
                validation_failure_reason=safety_err,
                contradiction_detected=False,
                fallback_triggered=True,
                fallback_reason="safety_policy_violation",
                fallback_mode="rule_based",
                should_exit=False,
            )

        if mode == "llm_no_validation":
            latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
            self._inferences_total += 1
            self._latency_sum_ms += latency_ms
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=generated + ("\n" if generated and not generated.endswith("\n") else ""),
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                llm_latency_ms=llm_latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=False,
                validation_valid=None,
                validation_status="not_applicable",
                validation_failure_reason=None,
                contradiction_detected=False,
                fallback_triggered=False,
                fallback_reason=None,
                fallback_mode=None,
                should_exit=False,
            )

        # llm_with_validation: semantic state consistency validation
        val = StateValidator.validate(
            command=cmd,
            generated_output=generated,
            rule_output=rule_output,
            rule_code=rule_code,
            username=responder.username,
            fs=responder.fs,
        )
        latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
        self._inferences_total += 1
        self._latency_sum_ms += latency_ms
        if val.contradiction_detected:
            self._contradictions_total += 1

        if not val.valid:
            reason = val.failure_reason or "state_validation_failed"
            self._fallbacks_total += 1
            self._fallback_reasons[reason] += 1
            return AiRespondData(
                session_id=payload.session_id,
                command=cmd,
                output=rule_output,
                exit_code=rule_code,
                working_directory=responder.fs.cwd,
                latency_ms=latency_ms,
                llm_latency_ms=llm_latency_ms,
                responder_mode=mode,
                model_name=self.model_id,
                model_revision=self.revision,
                validation_checked=True,
                validation_valid=False,
                validation_status=val.status,
                validation_failure_reason=val.failure_reason,
                contradiction_detected=val.contradiction_detected,
                fallback_triggered=True,
                fallback_reason=reason,
                fallback_mode="rule_based",
                should_exit=False,
            )

        return AiRespondData(
            session_id=payload.session_id,
            command=cmd,
            output=generated + ("\n" if generated and not generated.endswith("\n") else ""),
            exit_code=rule_code,
            working_directory=responder.fs.cwd,
            latency_ms=latency_ms,
            llm_latency_ms=llm_latency_ms,
            responder_mode=mode,
            model_name=self.model_id,
            model_revision=self.revision,
            validation_checked=True,
            validation_valid=True,
            validation_status=val.status,
            validation_failure_reason=None,
            contradiction_detected=False,
            fallback_triggered=False,
            fallback_reason=None,
            fallback_mode=None,
            should_exit=False,
        )


ai_worker = CentralizedAiWorker(get_settings())
