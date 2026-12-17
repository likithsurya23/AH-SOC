import asyncio
import logging
from typing import Any, Dict, Optional
import httpx
from config import HoneypotConfig

logger = logging.getLogger("ssh-honeypot.ingestion")


class IngestionClient:
    """
    Authenticated HTTP client for Express internal session, event, and heartbeat APIs.
    Handles transient failures with exponential backoff retries and treats duplicate
    ingestion (HTTP 409) idempotently.
    """

    def __init__(self, config: HoneypotConfig) -> None:
        self.config = config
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
                    logger.error("Failed %s after %d attempts: %s", path, attempt + 1, exc)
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
