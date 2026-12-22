import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app

REQUIRED_FRONTEND_ENDPOINTS = [
    "/health",
    "/api/health/ready",
    "/api/runtime/info",
    "/api/runtime/status",
    "/api/decoys",
    "/api/decoys/{decoy_id}",
    "/api/decoys/{decoy_id}/health",
    "/api/decoys/{decoy_id}/resources",
    "/api/decoys/{decoy_id}/logs",
    "/api/sessions",
    "/api/sessions/{session_id}",
    "/api/events",
    "/api/events/stats",
    "/api/ai/status",
    "/api/ai/health",
    "/api/ai/config",
    "/api/ai/metrics",
    "/api/evaluations/scenarios",
    "/api/evaluations/runs",
    "/api/evaluations/runs/{run_id}",
    "/api/evaluations/datasets/export",
    "/api/integration/soc/status",
    "/api/integration/soc/ws-ticket",
    "/api/integration/soc/control/history",
]


def test_production_openapi_contains_all_frontend_contracts() -> None:
    paths = set(app.openapi()["paths"].keys())
    missing = [ep for ep in REQUIRED_FRONTEND_ENDPOINTS if ep not in paths]
    assert not missing, f"Missing endpoints in FastAPI OpenAPI schema: {missing}"

    # Verify no /api/v1 prefix drift
    v1_paths = [p for p in paths if p.startswith("/api/v1")]
    assert not v1_paths, f"Unexpected /api/v1 paths found: {v1_paths}"

    # Verify /api/ws/events WebSocket route is mounted and enforces auth
    with TestClient(app) as client:
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/api/ws/events"):
                pass
