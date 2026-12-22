import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, Optional
import httpx
from config import HoneypotConfig

logger = logging.getLogger("ssh-honeypot.ingestion")


class IngestionClient:
    """
    Authenticated HTTP client for the local AH-Server FastAPI collector.
    Handles transient failures with exponential backoff retries, treats duplicate
    ingestion (HTTP 409) idempotently, and spools failed payloads locally for replay.
    """

    def __init__(self, config: HoneypotConfig) -> None:
        self.config = config
        spool_dir = Path(os.getenv("AH_LOCAL_SPOOL_DIR", "/tmp/ah_spool"))
        spool_dir.mkdir(parents=True, exist_ok=True)
        self._spool_path = spool_dir / f"{config.decoy_id}.jsonl"
        self._client = httpx.AsyncClient(
            base_url=config.backend_api_url,
            timeout=config.api_timeout_seconds,
            headers={
                "Content-Type": "application/json",
                "x-internal-token": config.internal_ingestion_secret,
                "x-decoy-id": config.decoy_id,
            },
        )

    async def close(self) -> None:
        await self._client.aclose()

    async def request_ai_response(
        self,
        session_id: str,
        username: str,
        command: str,
        responder_mode: str,
    ) -> Optional[Dict[str, Any]]:
        """Call the shared backend AI service instead of loading an LLM inside the container."""
        try:
            resp = await self._client.post(
                "/ai/respond",
                json={
                    "session_id": session_id,
                    "username": username,
                    "command": command,
                    "responder_mode": responder_mode,
                },
                timeout=max(self.config.api_timeout_seconds, self.config.llm_timeout_seconds + 5.0),
            )
            if 200 <= resp.status_code < 300:
                body = resp.json()
                if isinstance(body, dict) and body.get("success"):
                    return body.get("data")
            logger.warning("Shared AI service returned status=%s", resp.status_code)
        except Exception as exc:
            logger.warning("Shared AI service unreachable, falling back locally: %s", exc)
        return None

    def _spool_record(self, path: str, payload: Dict[str, Any]) -> None:
        try:
            with self._spool_path.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps({"path": path, "payload": payload}) + "\n")
        except OSError as exc:
            logger.warning("Failed to spool local event: %s", exc)

    async def _flush_spool(self) -> None:
        if not self._spool_path.exists():
            return
        try:
            lines = self._spool_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            return
        if not lines:
            return

        remaining = []
        for idx, line in enumerate(lines):
            try:
                entry = json.loads(line)
                resp = await self._client.post(entry["path"], json=entry["payload"])
                if resp.status_code >= 500:
                    remaining = lines[idx:]
                    break
            except Exception:
                remaining = lines[idx:]
                break

        try:
            if remaining:
                self._spool_path.write_text("\n".join(remaining) + "\n", encoding="utf-8")
            else:
                self._spool_path.unlink(missing_ok=True)
        except OSError:
            pass

    async def _post_with_retry(
        self,
        path: str,
        payload: Dict[str, Any],
        extra_headers: Optional[Dict[str, str]] = None,
        ignore_conflict: bool = False,
    ) -> Optional[Dict[str, Any]]:
        for attempt in range(self.config.api_max_retries):
            try:
                response = await self._client.post(
                    path,
                    json=payload,
                    headers=extra_headers,
                )
                if response.status_code == 409 and ignore_conflict:
                    logger.warning("Idempotent conflict on %s (409 ignored)", path)
                    return response.json()
                if response.status_code >= 500:
                    raise httpx.HTTPStatusError(
                        f"Server error {response.status_code}",
                        request=response.request,
                        response=response,
                    )
                response.raise_for_status()
                await self._flush_spool()
                return response.json()
            except (httpx.RequestError, httpx.HTTPStatusError) as exc:
                is_last = attempt == self.config.api_max_retries - 1
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code < 500:
                    logger.error(
                        "Non-retryable API error on %s: %s %s",
                        path,
                        exc.response.status_code,
                        exc.response.text,
                    )
                    return None
                if is_last:
                    logger.error("Failed %s after %d attempts: %s; spooling locally", path, attempt + 1, exc)
                    self._spool_record(path, payload)
                    return None
                backoff = 0.25 * (2**attempt)
                await asyncio.sleep(backoff)
        return None

    async def create_session(
        self,
        session_id: str,
        source_ip: str,
        source_port: Optional[int],
        username: str,
        started_at: str,
    ) -> bool:
        result = await self._post_with_retry(
            "/internal/sessions",
            {
                "sessionId": session_id,
                "decoyId": self.config.decoy_id,
                "serviceType": "ssh",
                "sourceIp": source_ip,
                "sourcePort": source_port,
                "sourceKind": "operational",
                "responderModeUsed": self.config.responder_mode,
                "startedAt": started_at,
                "metadata": {"username": username},
            },
            ignore_conflict=True,
        )
        return result is not None

    async def ingest_event(
        self,
        session_id: str,
        event_id: str,
        sequence_number: int,
        source_ip: str,
        timestamp: str,
        command: str,
        working_directory: str,
        exit_code: int,
        terminal_output: str,
        latency_ms: float,
        responder_mode: str = "rule_based",
        generated_response: Optional[str] = None,
        expected_outcome: Optional[str] = None,
        final_response: Optional[str] = None,
        model_name: Optional[str] = None,
        model_revision: Optional[str] = None,
        validation_checked: bool = False,
        validation_valid: Optional[bool] = None,
        validation_status: str = "not_applicable",
        validation_failure_reason: Optional[str] = None,
        contradiction_detected: bool = False,
        fallback_triggered: bool = False,
        fallback_reason: Optional[str] = None,
        fallback_mode: Optional[str] = None,
    ) -> bool:
        result = await self._post_with_retry(
            f"/internal/sessions/{session_id}/events",
            {
                "eventId": event_id,
                "sequenceNumber": sequence_number,
                "serviceType": "ssh",
                "sourceIp": source_ip,
                "timestamp": timestamp,
                "sourceKind": "operational",
                "responderMode": responder_mode,
                "modelName": model_name,
                "modelRevision": model_revision,
                "generatedResponse": generated_response if generated_response is not None else terminal_output,
                "expectedOutcome": expected_outcome,
                "finalResponse": final_response if final_response is not None else terminal_output,
                "latencyMs": latency_ms,
                "validation": {
                    "checked": validation_checked,
                    "valid": validation_valid,
                    "status": validation_status,
                    "failureReason": validation_failure_reason,
                    "contradictionDetected": contradiction_detected,
                },
                "fallback": {
                    "triggered": fallback_triggered,
                    "reason": fallback_reason,
                    "fallbackMode": fallback_mode,
                },
                "ssh": {
                    "command": command,
                    "workingDirectory": working_directory,
                    "exitCode": exit_code,
                    "terminalOutput": terminal_output,
                },
            },
            ignore_conflict=True,
        )
        return result is not None

    async def close_session(
        self, session_id: str, status: str, ended_at: str
    ) -> bool:
        result = await self._post_with_retry(
            f"/internal/sessions/{session_id}/close",
            {"status": status, "endedAt": ended_at},
            ignore_conflict=True,
        )
        return result is not None

    async def send_heartbeat(
        self,
        status: str,
        uptime_seconds: int,
        active_sessions_count: int,
        total_interactions_count: int,
    ) -> bool:
        result = await self._post_with_retry(
            f"/decoys/{self.config.decoy_id}/heartbeat",
            {
                "status": status,
                "uptimeSeconds": uptime_seconds,
                "activeSessionsCount": active_sessions_count,
                "totalInteractionsCount": total_interactions_count,
            },
            extra_headers={"x-decoy-heartbeat-token": self.config.internal_ingestion_secret},
        )
        return result is not None
