from datetime import datetime, timedelta, timezone
import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.db.models import SyncQueueItem
from app.db.session import SessionLocal
from app.infrastructure.soc_sync import SocSyncClient
from app.main import app
from app.modules.decoys.router import get_docker_runtime
from app.modules.integration.sync_worker import (
    process_sync_batch,
    register_with_soc,
    send_soc_heartbeat,
)
from tests.test_decoys_runtime import InMemoryDockerRuntime


class FakeSocTransportClient(SocSyncClient):
    """Test double simulating reachable or failing SOC backend responses."""

    def __init__(self, settings, fail_mode: bool = False) -> None:
        super().__init__(settings)
        self.fail_mode = fail_mode
        self.registered_payloads = []
        self.heartbeats = []
        self.batches = []

    def is_configured(self) -> bool:
        return True

    async def register_server(self, payload):
        if self.fail_mode:
            raise ConnectionError("SOC unreachable")
        self.registered_payloads.append(payload)
        return {"registration_id": f"soc-reg-{payload['server_id']}"}

    async def send_heartbeat(self, server_id, payload):
        if self.fail_mode:
            raise ConnectionError("SOC unreachable")
        self.heartbeats.append((server_id, payload))
        return {"ok": True}

    async def push_sync_batch(self, server_id, items):
        if self.fail_mode:
            raise ConnectionError("SOC unreachable")
        self.batches.append((server_id, items))
        return {
            "acked_ids": [i["outbox_id"] for i in items],
            "duplicate_ids": [],
            "failed_items": [],
        }


@pytest.mark.anyio
async def test_registration_heartbeat_outbox_ack_and_offline_recovery(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("SOC_SYNC_ENABLED", "true")
    monkeypatch.setenv("SOC_BACKEND_URL", "https://soc.example.internal")
    monkeypatch.setenv("SOC_SYNC_BATCH_SIZE", "500")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    try:
        settings = get_settings()
        with TestClient(app):
            with SessionLocal() as db:
                # Enqueue an outbox item
                item = SyncQueueItem(
                    entity_type="event",
                    entity_id=f"evt-sync-{uuid.uuid4().hex[:8]}",
                    operation="insert",
                    payload_json='{"command":"id"}',
                    status="pending",
                )
                db.add(item)
                db.commit()
                db.refresh(item)
                item_id = item.id

                # 1. Offline / failed delivery -> exponential backoff, stays pending
                failing_soc = FakeSocTransportClient(settings, fail_mode=True)
                fail_res = await process_sync_batch(db, settings, client=failing_soc)
                assert fail_res["failed"] >= 1
                db.refresh(item)
                assert item.status == "pending"
                assert item.retry_count == 1
                assert item.next_retry_at is not None

                # Reset next_retry_at to simulate backoff elapsed -> online recovery acks item
                item.next_retry_at = datetime.now(timezone.utc) - timedelta(seconds=1)
                db.commit()

                ok_soc = FakeSocTransportClient(settings, fail_mode=False)
                reg_res = await register_with_soc(db, settings, client=ok_soc)
                assert reg_res["registered"] is True

                hb_res = await send_soc_heartbeat(db, settings, client=ok_soc)
                assert hb_res["sent"] is True

                sync_res = await process_sync_batch(db, settings, client=ok_soc)
                assert sync_res["acked"] >= 1
                db.refresh(item)
                assert item.status == "acked"
                assert item.id == item_id
    finally:
        get_settings.cache_clear()


def test_remote_control_allowlist_expiration_and_idempotency(monkeypatch) -> None:
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("CONSOLE_READONLY_API_KEY", "readonly-console-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    fake_runtime = InMemoryDockerRuntime(get_settings())
    app.dependency_overrides[get_docker_runtime] = lambda: fake_runtime
    admin_headers = {"x-soc-api-key": "test-soc-key"}
    ro_headers = {"x-soc-api-key": "readonly-console-key"}

    try:
        with TestClient(app) as client:
            # Read-only key cannot issue control commands
            deny = client.post(
                "/api/integration/soc/control",
                headers=ro_headers,
                json={"request_id": "req-deny", "command_type": "ai.model.unload"},
            )
            assert deny.status_code == 401

            # Arbitrary / unsupported command rejected
            bad_cmd = client.post(
                "/api/integration/soc/control",
                headers=admin_headers,
                json={"request_id": f"req-bad-{uuid.uuid4().hex[:6]}", "command_type": "host.shell.exec"},
            )
            assert bad_cmd.status_code == 400
            assert bad_cmd.json()["error"]["code"] == "UNSUPPORTED_CONTROL_OPERATION"

            # Expired request rejected
            expired = client.post(
                "/api/integration/soc/control",
                headers=admin_headers,
                json={
                    "request_id": f"req-exp-{uuid.uuid4().hex[:6]}",
                    "command_type": "ai.model.unload",
                    "expires_at": "2020-01-01T00:00:00Z",
                },
            )
            assert expired.status_code == 400
            assert expired.json()["error"]["code"] == "CONTROL_REQUEST_EXPIRED"

            # Valid allowlisted command + idempotency
            req_id = f"req-ok-{uuid.uuid4().hex[:6]}"
            decoy_id = f"ssh-ctrl-{uuid.uuid4().hex[:6]}"
            r1 = client.post(
                "/api/integration/soc/control",
                headers=admin_headers,
                json={
                    "request_id": req_id,
                    "command_type": "decoy.create",
                    "target_decoy_id": decoy_id,
                    "params": {"decoy_id": decoy_id, "service_type": "ssh"},
                },
            )
            assert r1.status_code == 200
            assert r1.json()["data"]["status"] == "completed"
            assert r1.json()["data"]["idempotent"] is False

            # Replay same request_id -> idempotent return
            r2 = client.post(
                "/api/integration/soc/control",
                headers=admin_headers,
                json={
                    "request_id": req_id,
                    "command_type": "decoy.create",
                    "target_decoy_id": decoy_id,
                    "params": {"decoy_id": decoy_id, "service_type": "ssh"},
                },
            )
            assert r2.status_code == 200
            assert r2.json()["data"]["idempotent"] is True

            # Control history visible read-only
            hist = client.get("/api/integration/soc/control/history", headers=ro_headers)
            assert hist.status_code == 200
            assert any(h["request_id"] == req_id for h in hist.json()["data"])

            client.delete(f"/api/decoys/{decoy_id}", headers=admin_headers)
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()
