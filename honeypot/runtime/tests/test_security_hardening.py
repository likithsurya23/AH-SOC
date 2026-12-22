from fastapi.testclient import TestClient

from app.main import app


def test_security_headers_and_no_store_on_api() -> None:
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        assert resp.headers.get("x-content-type-options") == "nosniff"
        assert resp.headers.get("x-frame-options") == "DENY"
        assert resp.headers.get("referrer-policy") == "no-referrer"

        api_resp = client.get("/api/health/ready")
        assert api_resp.status_code == 200
        assert api_resp.headers.get("cache-control") == "no-store"
