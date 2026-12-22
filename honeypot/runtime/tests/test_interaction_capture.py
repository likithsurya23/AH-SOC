import uuid

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.core.config import get_settings
from app.main import app


@pytest.fixture()
def capture_client(monkeypatch):
    monkeypatch.setenv("INTERNAL_INGESTION_SECRET", "test-internal-secret")
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    try:
        with TestClient(app) as client:
            yield client
    finally:
        get_settings.cache_clear()


def test_internal_ingestion_requires_token(capture_client: TestClient) -> None:
    resp = capture_client.post(
        "/api/internal/sessions",
        json={
            "sessionId": f"sess-{uuid.uuid4().hex[:8]}",
            "decoyId": "decoy-ssh-01",
            "serviceType": "ssh",
            "sourceIp": "192.0.2.10",
        },
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_INTERNAL_TOKEN"


def test_ssh_http_db_capture_redaction_dedup_and_stats(capture_client: TestClient) -> None:
    internal_headers = {
        "x-internal-token": "test-internal-secret",
        "x-decoy-id": "decoy-ssh-01",
    }
    soc_headers = {"x-soc-api-key": "test-soc-key"}

    sess_ssh = f"sess-ssh-{uuid.uuid4().hex[:8]}"
    sess_http = f"sess-http-{uuid.uuid4().hex[:8]}"
    sess_db = f"sess-db-{uuid.uuid4().hex[:8]}"

    # 1. Create SSH session + ingest SSH event with secret in command
    r_sess = capture_client.post(
        "/api/internal/sessions",
        headers=internal_headers,
        json={
            "sessionId": sess_ssh,
            "decoyId": "decoy-ssh-01",
            "serviceType": "ssh",
            "sourceIp": "198.51.100.42",
            "sourcePort": 54321,
            "responderModeUsed": "llm_with_validation",
            "metadata": {"username": "root"},
        },
    )
    assert r_sess.status_code == 201
    assert r_sess.json()["data"]["duplicate"] is False

    evt_ssh_id = f"evt-ssh-{uuid.uuid4().hex[:8]}"
    r_evt = capture_client.post(
        f"/api/internal/sessions/{sess_ssh}/events",
        headers=internal_headers,
        json={
            "eventId": evt_ssh_id,
            "sequenceNumber": 1,
            "serviceType": "ssh",
            "sourceIp": "198.51.100.42",
            "responderMode": "llm_with_validation",
            "modelName": "Qwen/Qwen2.5-Coder-3B-Instruct",
            "modelRevision": "main",
            "latencyMs": 145.5,
            "validation": {
                "checked": True,
                "valid": False,
                "status": "failed",
                "contradictionDetected": True,
            },
            "fallback": {
                "triggered": True,
                "reason": "state_contradiction",
                "fallbackMode": "rule_based",
            },
            "ssh": {
                "command": "export API_TOKEN=supersecret123 && id",
                "workingDirectory": "/root",
                "exitCode": 0,
                "terminalOutput": "uid=0(root) gid=0(root)",
            },
        },
    )
    assert r_evt.status_code == 201
    evt_data = r_evt.json()["data"]["event"]
    assert r_evt.json()["data"]["duplicate"] is False
    assert "supersecret123" not in evt_data["command"]
    assert "[REDACTED]" in evt_data["command"]
    assert evt_data["contradiction_detected"] is True
    assert evt_data["fallback_triggered"] is True

    # Duplicate eventId is prevented idempotently
    r_dup = capture_client.post(
        f"/api/internal/sessions/{sess_ssh}/events",
        headers=internal_headers,
        json={
            "eventId": evt_ssh_id,
            "sequenceNumber": 1,
            "serviceType": "ssh",
            "sourceIp": "198.51.100.42",
        },
    )
    assert r_dup.status_code == 201
    assert r_dup.json()["data"]["duplicate"] is True

    # 2. HTTP session + event with sensitive header redaction
    capture_client.post(
        "/api/internal/sessions",
        headers={**internal_headers, "x-decoy-id": "decoy-http-01"},
        json={
            "sessionId": sess_http,
            "decoyId": "decoy-http-01",
            "serviceType": "http",
            "sourceIp": "203.0.113.9",
        },
    )
    r_http = capture_client.post(
        f"/api/internal/sessions/{sess_http}/events",
        headers={**internal_headers, "x-decoy-id": "decoy-http-01"},
        json={
            "eventId": f"evt-http-{uuid.uuid4().hex[:8]}",
            "sequenceNumber": 1,
            "serviceType": "http",
            "sourceIp": "203.0.113.9",
            "latencyMs": 12.0,
            "http": {
                "method": "POST",
                "path": "/admin/login",
                "headers": {"Authorization": "Bearer secret-jwt-token", "User-Agent": "curl/8.0"},
                "bodySnippet": "password=mysecretpassword",
                "statusCode": 401,
            },
        },
    )
    assert r_http.status_code == 201
    http_payload = r_http.json()["data"]["event"]["payload"]["http"]
    assert http_payload["headers"]["Authorization"] == "[REDACTED]"
    assert "mysecretpassword" not in http_payload["bodySnippet"]

    # 3. Database (MySQL) session + event
    capture_client.post(
        "/api/internal/sessions",
        headers={**internal_headers, "x-decoy-id": "decoy-db-01"},
        json={
            "sessionId": sess_db,
            "decoyId": "decoy-db-01",
            "serviceType": "database",
            "sourceIp": "203.0.113.77",
        },
    )
    r_db = capture_client.post(
        f"/api/internal/sessions/{sess_db}/events",
        headers={**internal_headers, "x-decoy-id": "decoy-db-01"},
        json={
            "eventId": f"evt-db-{uuid.uuid4().hex[:8]}",
            "sequenceNumber": 1,
            "serviceType": "database",
            "sourceIp": "203.0.113.77",
            "latencyMs": 8.5,
            "database": {
                "engine": "mysql",
                "databaseName": "corp_ledger",
                "query": "SELECT * FROM users;",
                "affectedRows": 0,
            },
        },
    )
    assert r_db.status_code == 201

    # Close SSH session & send heartbeat
    r_close = capture_client.post(
        f"/api/internal/sessions/{sess_ssh}/close",
        headers=internal_headers,
        json={"status": "closed"},
    )
    assert r_close.status_code == 200
    assert r_close.json()["data"]["session"]["status"] == "closed"

    r_hb = capture_client.post(
        "/api/decoys/decoy-ssh-01/heartbeat",
        headers={"x-decoy-heartbeat-token": "test-internal-secret"},
        json={"status": "running", "uptimeSeconds": 42, "activeSessionsCount": 0, "totalInteractionsCount": 1},
    )
    assert r_hb.status_code == 200

    # Query sessions, events, and stats
    sessions_resp = capture_client.get("/api/sessions?service_type=ssh&limit=10", headers=soc_headers)
    assert sessions_resp.status_code == 200
    assert sessions_resp.json()["data"]["total"] >= 1

    events_resp = capture_client.get("/api/events?fallback_triggered=true", headers=soc_headers)
    assert events_resp.status_code == 200
    assert events_resp.json()["data"]["total"] >= 1

    stats_resp = capture_client.get("/api/events/stats", headers=soc_headers)
    assert stats_resp.status_code == 200
    stats = stats_resp.json()["data"]
    assert stats["total_events"] >= 3
    assert stats["pending_sync_items"] >= 3
    assert stats["fallback_count"] >= 1
    assert stats["contradiction_count"] >= 1


def test_websocket_auth_and_post_commit_streaming(capture_client: TestClient) -> None:
    # Reject invalid token
    with pytest.raises(WebSocketDisconnect):
        with capture_client.websocket_connect("/api/ws/events?token=wrong-token"):
            pass

    # Valid token receives committed event
    sess_id = f"sess-ws-{uuid.uuid4().hex[:8]}"
    internal_headers = {
        "x-internal-token": "test-internal-secret",
        "x-decoy-id": "decoy-http-01",
    }
    capture_client.post(
        "/api/internal/sessions",
        headers=internal_headers,
        json={
            "sessionId": sess_id,
            "decoyId": "decoy-http-01",
            "serviceType": "http",
            "sourceIp": "192.0.2.99",
        },
    )

    with capture_client.websocket_connect("/api/ws/events?token=test-soc-key") as ws:
        evt_id = f"evt-ws-{uuid.uuid4().hex[:8]}"
        capture_client.post(
            f"/api/internal/sessions/{sess_id}/events",
            headers=internal_headers,
            json={
                "eventId": evt_id,
                "sequenceNumber": 1,
                "serviceType": "http",
                "sourceIp": "192.0.2.99",
                "http": {"method": "GET", "path": "/.env", "statusCode": 404},
            },
        )
        msg = ws.receive_json()
        assert msg["type"] == "interaction.event"
        assert msg["data"]["event_id"] == evt_id
        assert msg["data"]["command"] == "GET /.env"
