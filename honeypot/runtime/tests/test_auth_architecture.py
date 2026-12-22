import uuid

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.modules.decoys.router import get_docker_runtime
from tests.test_decoys_runtime import InMemoryDockerRuntime


def test_scoped_console_readonly_vs_soc_admin(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "admin-soc-key")
    monkeypatch.setenv("CONSOLE_READONLY_API_KEY", "readonly-console-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    try:
        with TestClient(app) as client:
            # Read-only key can read telemetry & issue WS tickets
            assert (
                client.get("/api/runtime/info", headers={"x-soc-api-key": "readonly-console-key"}).status_code
                == 200
            )
            assert (
                client.get("/api/decoys", headers={"x-soc-api-key": "readonly-console-key"}).status_code
                == 200
            )
            ticket_resp = client.post(
                "/api/integration/soc/ws-ticket",
                headers={"x-soc-api-key": "readonly-console-key"},
            )
            assert ticket_resp.status_code == 200
            ticket = ticket_resp.json()["data"]["ticket"]
            assert ticket.startswith("ws.")
            assert "admin-soc-key" not in ticket

            # Read-only key CANNOT perform admin mutations
            deny_create = client.post(
                "/api/decoys",
                headers={"x-soc-api-key": "readonly-console-key"},
                json={"service_type": "ssh"},
            )
            assert deny_create.status_code == 401

            deny_prune = client.post(
                "/api/events/retention/prune",
                headers={"x-soc-api-key": "readonly-console-key"},
            )
            assert deny_prune.status_code == 401

            # Ephemeral WS ticket authenticates WebSocket stream
            with client.websocket_connect(f"/api/ws/events?ticket={ticket}"):
                pass
    finally:
        get_settings.cache_clear()


def test_per_decoy_instance_token_and_rotation(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "admin-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("INTERNAL_INGESTION_SECRET", "global-fallback-secret")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    fake_runtime = InMemoryDockerRuntime(get_settings())
    app.dependency_overrides[get_docker_runtime] = lambda: fake_runtime
    decoy_id = f"ssh-tok-{uuid.uuid4().hex[:6]}"
    try:
        with TestClient(app) as client:
            admin_headers = {"x-soc-api-key": "admin-soc-key"}
            create_resp = client.post(
                "/api/decoys",
                headers=admin_headers,
                json={"decoy_id": decoy_id, "service_type": "ssh"},
            )
            assert create_resp.status_code == 201
            instance_token = fake_runtime.created_specs[-1].environment["INTERNAL_INGESTION_SECRET"]
            assert instance_token.startswith("ahd_")

            # Instance token authenticates heartbeat
            hb1 = client.post(
                f"/api/decoys/{decoy_id}/heartbeat",
                headers={"x-decoy-heartbeat-token": instance_token},
                json={"status": "running", "uptimeSeconds": 10},
            )
            assert hb1.status_code == 200

            # Rotate token; both new and previous token work during grace period
            rot = client.post(f"/api/decoys/{decoy_id}/rotate-token", headers=admin_headers)
            assert rot.status_code == 200
            new_token = rot.json()["data"]["ingestion_token"]
            assert new_token != instance_token

            hb2 = client.post(
                f"/api/decoys/{decoy_id}/heartbeat",
                headers={"x-decoy-heartbeat-token": new_token},
                json={"status": "running", "uptimeSeconds": 20},
            )
            assert hb2.status_code == 200

            hb_prev = client.post(
                f"/api/decoys/{decoy_id}/heartbeat",
                headers={"x-decoy-heartbeat-token": instance_token},
                json={"status": "running", "uptimeSeconds": 21},
            )
            assert hb_prev.status_code == 200

            client.delete(f"/api/decoys/{decoy_id}", headers=admin_headers)
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()


def test_soc_key_rotation_support(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "new-soc-key")
    monkeypatch.setenv("SOC_API_KEY_PREVIOUS", "old-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            assert client.get("/api/runtime/info", headers={"x-soc-api-key": "new-soc-key"}).status_code == 200
            assert client.get("/api/runtime/info", headers={"x-soc-api-key": "old-soc-key"}).status_code == 200
            assert client.get("/api/runtime/info", headers={"x-soc-api-key": "bad-key"}).status_code == 401
    finally:
        get_settings.cache_clear()
