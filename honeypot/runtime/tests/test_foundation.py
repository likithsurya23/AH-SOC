import time

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.security import compute_hmac_signature
from app.main import app


def test_persistent_server_identity(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            headers = {"x-soc-api-key": "test-soc-key"}
            first = client.get("/api/runtime/info", headers=headers)
            second = client.get("/api/runtime/info", headers=headers)
            assert first.status_code == 200
            assert second.status_code == 200
            body1 = first.json()
            body2 = second.json()
            assert body1["success"] is True
            assert body1["data"]["server_id"].startswith("ah-")
            assert body1["data"]["server_id"] == body2["data"]["server_id"]
    finally:
        get_settings.cache_clear()


def test_runtime_status_uses_actual_psutil_metrics(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            response = client.get("/api/runtime/status", headers={"x-soc-api-key": "test-soc-key"})
            assert response.status_code == 200
            body = response.json()
            assert body["success"] is True
            data = body["data"]
            assert data["memory"]["total_mb"] > 0
            assert data["disk"]["total_gb"] > 0
            assert data["process"]["pid"] > 0
            assert data["process"]["uptime_seconds"] >= 0
    finally:
        get_settings.cache_clear()


def test_soc_status_independent_mode(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            response = client.get("/api/integration/soc/status", headers={"x-soc-api-key": "test-soc-key"})
            assert response.status_code == 200
            body = response.json()
            assert body["success"] is True
            assert body["data"]["independent_mode"] is True
            assert body["data"]["connectivity"] == "disabled"
    finally:
        get_settings.cache_clear()


def test_soc_service_auth_and_error_envelope(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "test-soc-secret")
    get_settings.cache_clear()

    try:
        with TestClient(app) as client:
            # Missing headers -> consistent error envelope
            unauth = client.get("/api/integration/soc/verify")
            assert unauth.status_code == 401
            unauth_body = unauth.json()
            assert unauth_body["success"] is False
            assert unauth_body["error"]["code"] == "UNAUTHORIZED_SOC_CLIENT"

            # Valid API key + HMAC signature
            ts = str(int(time.time()))
            sig = compute_hmac_signature(
                secret="test-soc-secret",
                timestamp=ts,
                method="GET",
                path="/api/integration/soc/verify",
                body=b"",
            )
            auth = client.get(
                "/api/integration/soc/verify",
                headers={
                    "x-soc-api-key": "test-soc-key",
                    "x-soc-timestamp": ts,
                    "x-soc-signature": sig,
                },
            )
            assert auth.status_code == 200
            auth_body = auth.json()
            assert auth_body["success"] is True
            assert auth_body["data"]["authenticated"] is True
            assert auth_body["data"]["auth_mode"] == "hmac+api_key"
    finally:
        get_settings.cache_clear()
