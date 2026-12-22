from typing import Dict, List

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.infrastructure.docker_runtime import (
    ContainerInspectInfo,
    ContainerResourceStats,
    ContainerSpec,
    DockerRuntimeAdapter,
)
from app.main import app
from app.modules.decoys.router import get_docker_runtime


class InMemoryDockerRuntime(DockerRuntimeAdapter):
    """Test double simulating Docker Engine state transitions and strict isolation capture."""

    def __init__(self, settings) -> None:
        super().__init__(settings)
        self.containers: Dict[str, dict] = {}
        self.created_specs: List[ContainerSpec] = []
        self.counter = 0

    def ping(self) -> bool:
        return True

    def create_container(self, spec: ContainerSpec) -> str:
        self._validate_approved_image(spec.service_type, spec.image)
        self.counter += 1
        cid = f"cid-{self.counter:04d}"
        self.created_specs.append(spec)
        self.containers[cid] = {
            "container_id": cid,
            "container_name": spec.container_name,
            "status": "created",
            "running": False,
            "image": spec.image,
            "host_port": spec.host_port,
            "restart_count": 0,
        }
        return cid

    def _find(self, ref: str) -> dict:
        if ref in self.containers:
            return self.containers[ref]
        for item in self.containers.values():
            if item["container_name"] == ref:
                return item
        raise KeyError(ref)

    def start_container(self, container_ref: str) -> ContainerInspectInfo:
        c = self._find(container_ref)
        c["status"] = "running"
        c["running"] = True
        return self.inspect_container(c["container_id"])

    def stop_container(self, container_ref: str, timeout: int = 10) -> ContainerInspectInfo:
        c = self._find(container_ref)
        c["status"] = "exited"
        c["running"] = False
        return self.inspect_container(c["container_id"])

    def restart_container(self, container_ref: str, timeout: int = 10) -> ContainerInspectInfo:
        c = self._find(container_ref)
        c["status"] = "running"
        c["running"] = True
        c["restart_count"] += 1
        return self.inspect_container(c["container_id"])

    def remove_container(self, container_ref: str) -> None:
        try:
            c = self._find(container_ref)
            self.containers.pop(c["container_id"], None)
        except KeyError:
            return

    def inspect_container(self, container_ref: str) -> ContainerInspectInfo:
        c = self._find(container_ref)
        return ContainerInspectInfo(
            container_id=c["container_id"],
            container_name=c["container_name"],
            status=c["status"],
            running=c["running"],
            image=c["image"],
            health_status="healthy" if c["running"] else None,
            started_at="2026-12-20T12:00:00Z" if c["running"] else None,
            finished_at=None,
            restart_count=c["restart_count"],
            host_port=c["host_port"],
        )

    def list_managed_containers(self) -> List[ContainerInspectInfo]:
        return [self.inspect_container(cid) for cid in self.containers]

    def get_container_stats(self, container_ref: str) -> ContainerResourceStats:
        self._find(container_ref)
        return ContainerResourceStats(
            cpu_percent=1.25,
            memory_usage_mb=42.5,
            memory_limit_mb=256.0,
            memory_percent=16.6,
            network_rx_bytes=1024,
            network_tx_bytes=512,
            pids=4,
        )

    def get_container_logs(self, container_ref: str, tail: int = 100) -> str:
        c = self._find(container_ref)
        return f"2026-12-20T12:00:00Z {c['container_name']} listening on port\n"


@pytest.fixture()
def decoy_client(monkeypatch):
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()

    fake_runtime = InMemoryDockerRuntime(get_settings())
    app.dependency_overrides[get_docker_runtime] = lambda: fake_runtime
    try:
        with TestClient(app) as client:
            yield client, fake_runtime
    finally:
        app.dependency_overrides.clear()
        get_settings.cache_clear()


def test_decoys_require_soc_authentication(decoy_client) -> None:
    client, _ = decoy_client
    resp = client.get("/api/decoys")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "UNAUTHORIZED_SOC_CLIENT"


def test_cowrie_excluded_as_baseline(decoy_client) -> None:
    client, _ = decoy_client
    resp = client.post(
        "/api/decoys",
        headers={"x-soc-api-key": "test-soc-key"},
        json={"service_type": "cowrie"},
    )
    assert resp.status_code == 422


def test_decoy_lifecycle_idempotency_and_isolation(decoy_client) -> None:
    client, fake_runtime = decoy_client
    headers = {"x-soc-api-key": "test-soc-key"}

    # Create two isolated decoys with auto-allocated unique ports
    r1 = client.post(
        "/api/decoys",
        headers=headers,
        json={"decoy_id": "ssh-alpha", "service_type": "ssh", "start_immediately": True},
    )
    assert r1.status_code == 201
    d1 = r1.json()["data"]
    assert d1["status"] == "running"
    assert d1["container_port"] == 2222

    r2 = client.post(
        "/api/decoys",
        headers=headers,
        json={"decoy_id": "http-beta", "service_type": "http"},
    )
    assert r2.status_code == 201
    d2 = r2.json()["data"]
    assert d2["host_port"] != d1["host_port"]
    assert d2["container_port"] == 8080

    # Idempotent start on already-running decoy
    start_again = client.post("/api/decoys/ssh-alpha/start", headers=headers)
    assert start_again.status_code == 200
    assert start_again.json()["data"]["idempotent"] is True

    # Health, resources, logs, and config update
    health = client.get("/api/decoys/ssh-alpha/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["data"]["running"] is True

    resources = client.get("/api/decoys/ssh-alpha/resources", headers=headers)
    assert resources.status_code == 200
    assert resources.json()["data"]["pids"] == 4

    logs = client.get("/api/decoys/ssh-alpha/logs?tail=50", headers=headers)
    assert logs.status_code == 200
    assert "ah-ssh-alpha" in logs.json()["data"]["logs"]

    patch = client.patch(
        "/api/decoys/ssh-alpha/config",
        headers=headers,
        json={"responder_mode": "llm_with_validation", "auto_start": True},
    )
    assert patch.status_code == 200
    assert patch.json()["data"]["responder_mode"] == "llm_with_validation"
    assert patch.json()["data"]["auto_start"] is True

    # Stop & idempotent stop
    stop1 = client.post("/api/decoys/ssh-alpha/stop", headers=headers)
    assert stop1.status_code == 200
    assert stop1.json()["data"]["idempotent"] is False
    stop2 = client.post("/api/decoys/ssh-alpha/stop", headers=headers)
    assert stop2.status_code == 200
    assert stop2.json()["data"]["idempotent"] is True

    # Reconciliation detects externally removed container
    fake_runtime.containers.pop(d2["container_id"])
    rec = client.post("/api/decoys/reconcile", headers=headers)
    assert rec.status_code == 200
    assert rec.json()["data"]["missing_containers"] >= 1

    # Delete & idempotent delete
    del1 = client.delete("/api/decoys/ssh-alpha", headers=headers)
    assert del1.status_code == 200
    assert del1.json()["data"]["idempotent"] is False

    del2 = client.delete("/api/decoys/ssh-alpha", headers=headers)
    assert del2.status_code == 200
    assert del2.json()["data"]["idempotent"] is True

    client.delete("/api/decoys/http-beta", headers=headers)

    # Verify strict localhost bind and shared AI service flag on provisioned SSH spec
    ssh_specs = [s for s in fake_runtime.created_specs if s.service_type == "ssh"]
    assert ssh_specs
    assert ssh_specs[0].bind_host == "127.0.0.1"
    assert ssh_specs[0].environment.get("USE_SHARED_AI_SERVICE") == "true"


def test_docker_runtime_adapter_enforces_isolation_and_localhost_bind():
    class FakeContainer:
        id = "cid-isolation-1"

    class FakeContainers:
        def __init__(self):
            self.last_kwargs = None

        def create(self, **kwargs):
            self.last_kwargs = kwargs
            return FakeContainer()

    class FakeClient:
        def __init__(self):
            self.containers = FakeContainers()
            self.images = type("Imgs", (), {"get": lambda _self, _img: True})()
            self.networks = type("Nets", (), {"get": lambda _self, _net: True})()

        def ping(self):
            return True

    settings = get_settings()
    adapter = DockerRuntimeAdapter(settings)
    fake_client = FakeClient()
    adapter._client = fake_client

    spec = ContainerSpec(
        decoy_id="decoy-ssh-01",
        service_type="ssh",
        container_name="ah-decoy-ssh-01",
        image=settings.decoy_ssh_image,
        container_port=2222,
        host_port=2222,
        environment={"USE_SHARED_AI_SERVICE": "true"},
        cpu_limit_millicores=500,
        memory_limit_mb=256,
        bind_host="127.0.0.1",
    )
    cid = adapter.create_container(spec)
    assert cid == "cid-isolation-1"
    kwargs = fake_client.containers.last_kwargs
    assert kwargs["ports"] == {"2222/tcp": ("127.0.0.1", 2222)}
    assert kwargs["privileged"] is False
    assert kwargs["read_only"] is True
    assert kwargs["cap_drop"] == ["ALL"]
    assert kwargs["security_opt"] == ["no-new-privileges:true"]
    assert kwargs["pids_limit"] == settings.decoy_pids_limit
