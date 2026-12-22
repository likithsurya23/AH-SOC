import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, Optional
import httpx
from config import HttpHoneypotConfig

logger = logging.getLogger("http-honeypot.ingestion")


class HttpIngestionClient:
    def __init__(self, config: HttpHoneypotConfig) -> None:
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
                response = await self._client.post(path, json=payload, headers=extra_headers)
                if response.status_code == 409 and ignore_conflict:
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
                if isinstance(exc, httpx.HTTPStatusError) and exc.response.status_code < 500:
                    logger.error("Non-retryable API error on %s: %s", path, exc.response.status_code)
                    return None
                if attempt == self.config.api_max_retries - 1:
                    logger.error("Failed %s after %d attempts: %s; spooling locally", path, attempt + 1, exc)
                    self._spool_record(path, payload)
                    return None
                await asyncio.sleep(0.25 * (2**attempt))
        return None

    async def create_session(
        self, session_id: str, source_ip: str, source_port: Optional[int], started_at: str
    ) -> bool:
        res = await self._post_with_retry(
            "/internal/sessions",
            {
                "sessionId": session_id,
                "decoyId": self.config.decoy_id,
                "serviceType": "http",
                "sourceIp": source_ip,
                "sourcePort": source_port,
                "sourceKind": "operational",
                "responderModeUsed": "rule_based",
                "startedAt": started_at,
            },
            ignore_conflict=True,
        )
        return res is not None

    async def ingest_event(
        self,
        session_id: str,
        event_id: str,
        sequence_number: int,
        source_ip: str,
        timestamp: str,
        method: str,
        path: str,
        query_params: Dict[str, str],
        headers: Dict[str, str],
        body_snippet: str,
        status_code: int,
        response_snippet: str,
        latency_ms: float,
    ) -> bool:
        res = await self._post_with_retry(
            f"/internal/sessions/{session_id}/events",
            {
                "eventId": event_id,
                "sequenceNumber": sequence_number,
                "serviceType": "http",
                "sourceIp": source_ip,
                "timestamp": timestamp,
                "sourceKind": "operational",
                "responderMode": "rule_based",
                "generatedResponse": response_snippet,
                "expectedOutcome": response_snippet,
                "finalResponse": response_snippet,
                "latencyMs": latency_ms,
                "validation": {"checked": False, "valid": None, "status": "not_applicable"},
                "fallback": {"triggered": False, "fallbackMode": None},
                "http": {
                    "method": method,
                    "path": path,
                    "queryParams": query_params,
                    "headers": headers,
                    "bodySnippet": body_snippet,
                    "statusCode": status_code,
                    "responseBodySnippet": response_snippet,
                },
            },
            ignore_conflict=True,
        )
        return res is not None

    async def close_session(self, session_id: str, status: str, ended_at: str) -> bool:
        res = await self._post_with_retry(
            f"/internal/sessions/{session_id}/close",
            {"status": status, "endedAt": ended_at},
            ignore_conflict=True,
        )
        return res is not None

    async def send_heartbeat(
        self, status: str, uptime_seconds: int, active_sessions: int, total_interactions: int
    ) -> bool:
        res = await self._post_with_retry(
            f"/decoys/{self.config.decoy_id}/heartbeat",
            {
                "status": status,
                "uptimeSeconds": uptime_seconds,
                "activeSessionsCount": active_sessions,
                "totalInteractionsCount": total_interactions,
            },
            extra_headers={"x-decoy-heartbeat-token": self.config.internal_ingestion_secret},
        )
        return res is not None
