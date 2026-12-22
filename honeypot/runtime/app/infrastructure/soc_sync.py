"""Service-to-service client for bidirectional Node.js/Express/MongoDB SOC integration."""

import json
import time
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import Settings
from app.core.security import compute_hmac_signature


class SocSyncClient:
    """Signed HTTP/HTTPS adapter for communicating with the external SOC backend."""

    def __init__(self, settings: Settings) -> None:
        self.enabled = settings.soc_sync_enabled
        self.base_url = settings.soc_backend_url.rstrip("/") if settings.soc_backend_url else ""
        self.api_key = settings.soc_api_key
        self.shared_secret = settings.soc_shared_secret
        self.timeout = settings.soc_request_timeout_seconds
        self.tls_verify = settings.soc_tls_verify

    def is_configured(self) -> bool:
        return bool(self.enabled and self.base_url)

    def _build_headers(self, method: str, path: str, body_bytes: bytes) -> Dict[str, str]:
        headers: Dict[str, str] = {"Content-Type": "application/json"}
        if self.api_key:
            headers["x-soc-api-key"] = self.api_key
        if self.shared_secret:
            ts = str(int(time.time()))
            sig = compute_hmac_signature(
                secret=self.shared_secret,
                timestamp=ts,
                method=method,
                path=path,
                body=body_bytes,
            )
            headers["x-soc-timestamp"] = ts
            headers["x-soc-signature"] = sig
        return headers

    async def _post_signed(self, path: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        if not self.is_configured():
            raise RuntimeError("SOC integration is disabled or SOC_BACKEND_URL is not set")
        body_bytes = json.dumps(payload, default=str).encode("utf-8")
        headers = self._build_headers("POST", path, body_bytes)
        async with httpx.AsyncClient(timeout=self.timeout, verify=self.tls_verify) as client:
            response = await client.post(
                f"{self.base_url}{path}",
                content=body_bytes,
                headers=headers,
            )
        response.raise_for_status()
        return response.json() if response.content else {}

    async def probe_connectivity(self) -> tuple[str, Optional[str]]:
        """Check SOC backend reachability without blocking independent AH-Server operation."""
        if not self.enabled:
            return "disabled", "Standalone mode active (SOC_SYNC_ENABLED=false)"
        if not self.base_url:
            return "misconfigured", "SOC_BACKEND_URL is not set"

        headers = self._build_headers("GET", "/health", b"")
        try:
            async with httpx.AsyncClient(timeout=self.timeout, verify=self.tls_verify) as client:
                response = await client.get(f"{self.base_url}/health", headers=headers)
            if response.status_code < 400:
                return "reachable", f"HTTP {response.status_code}"
            return "degraded", f"HTTP {response.status_code}"
        except httpx.RequestError as exc:
            return "unreachable", str(exc)

    async def register_server(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        return await self._post_signed("/api/servers/register", payload)

    async def send_heartbeat(self, server_id: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        return await self._post_signed(f"/api/servers/{server_id}/heartbeat", payload)

    async def push_sync_batch(self, server_id: str, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        return await self._post_signed(
            f"/api/servers/{server_id}/sync/batch",
            {"server_id": server_id, "items": items},
        )

    async def report_control_result(
        self, server_id: str, request_id: str, payload: Dict[str, Any]
    ) -> Dict[str, Any]:
        return await self._post_signed(
            f"/api/servers/{server_id}/control/{request_id}/result",
            payload,
        )
