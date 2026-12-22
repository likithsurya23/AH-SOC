from fastapi.testclient import TestClient

from app.main import app


def test_health_liveness() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "ok"


def test_api_health_readiness() -> None:
    with TestClient(app) as client:
        response = client.get("/api/health/ready")
        assert response.status_code == 200
        payload = response.json()
        assert payload["status"] == "ready"
        assert payload["database"] == "connected"
        assert payload["storage"] == "ready"
        assert payload["server_id"].startswith("ah-")
        assert payload["soc_sync"] == "standalone"
