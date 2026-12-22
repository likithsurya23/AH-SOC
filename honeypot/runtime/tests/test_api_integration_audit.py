from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app


def test_all_console_read_endpoints_return_200_without_docker(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("CONSOLE_READONLY_API_KEY", "readonly-console-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    headers = {"x-soc-api-key": "readonly-console-key"}
    try:
        with TestClient(app) as client:
            endpoints = [
                "/health",
                "/api/health/ready",
                "/api/runtime/info",
                "/api/runtime/status",
                "/api/decoys",
                "/api/sessions",
                "/api/events",
                "/api/events?service_type=ssh",
                "/api/events?protocol=http",
                "/api/events/stats",
                "/api/ai/status",
                "/api/ai/health",
                "/api/ai/config",
                "/api/ai/metrics",
                "/api/evaluations/scenarios",
                "/api/evaluations/runs",
                "/api/evaluations/datasets/export?format=json&source_kind=all",
                "/api/integration/soc/status",
                "/api/integration/soc/control/history",
            ]
            for path in endpoints:
                resp = client.get(path, headers=headers)
                assert resp.status_code == 200, f"{path} returned {resp.status_code}: {resp.text}"
    finally:
        get_settings.cache_clear()
