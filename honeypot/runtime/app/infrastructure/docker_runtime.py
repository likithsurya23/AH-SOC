"""Modular Docker-based runtime engine with strict container isolation for decoys."""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

import docker
from docker.errors import APIError, DockerException, ImageNotFound, NotFound
from fastapi import status

from app.core.config import Settings
from app.core.exceptions import AppException


@dataclass(frozen=True)
class ContainerSpec:
    decoy_id: str
    service_type: str
    container_name: str
    image: str
    container_port: int
    host_port: int
    environment: Dict[str, str]
    cpu_limit_millicores: int
    memory_limit_mb: int
    bind_host: str = "127.0.0.1"


@dataclass(frozen=True)
class ContainerInspectInfo:
    container_id: str
    container_name: str
    status: str
    running: bool
    image: str
    health_status: Optional[str]
    started_at: Optional[str]
    finished_at: Optional[str]
    restart_count: int
    host_port: Optional[int]


@dataclass(frozen=True)
class ContainerResourceStats:
    cpu_percent: float
    memory_usage_mb: float
    memory_limit_mb: float
    memory_percent: float
    network_rx_bytes: int
    network_tx_bytes: int
    pids: int


class DockerRuntimeAdapter:
    """Wraps Docker SDK operations with strict isolation, allowlists, and safe error mapping."""

    MANAGED_LABEL_KEY = "managed_by"
    MANAGED_LABEL_VALUE = "ah-server"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._client: Optional[docker.DockerClient] = None

    def _get_client(self) -> docker.DockerClient:
        if self._client is None:
            try:
                self._client = docker.from_env()
                self._client.ping()
            except DockerException as exc:
                self._client = None
                raise AppException(
                    code="DOCKER_UNAVAILABLE",
                    message=f"Docker daemon is unavailable: {exc}",
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                ) from exc
        return self._client

    def ping(self) -> bool:
        """Return True if Docker daemon is reachable, False otherwise."""
        try:
            self._get_client().ping()
            return True
        except AppException:
            return False

    def ensure_isolated_network(self) -> str:
        """Ensure the restricted isolated decoy network exists."""
        client = self._get_client()
        network_name = self.settings.decoy_network_name
        try:
            client.networks.get(network_name)
        except NotFound:
            try:
                client.networks.create(
                    name=network_name,
                    driver="bridge",
                    internal=self.settings.decoy_network_internal,
                    labels={self.MANAGED_LABEL_KEY: self.MANAGED_LABEL_VALUE},
                )
            except APIError as exc:
                raise AppException(
                    code="DOCKER_NETWORK_ERROR",
                    message=f"Failed to create isolated decoy network: {exc}",
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                ) from exc
        return network_name

    def _validate_approved_image(self, service_type: str, image: str) -> None:
        approved = self.settings.approved_decoy_images.get(service_type)
        if not approved or image != approved:
            raise AppException(
                code="UNAPPROVED_DECOY_IMAGE",
                message=f"Image '{image}' is not in the approved allowlist for '{service_type}'",
                status_code=status.HTTP_400_BAD_REQUEST,
            )

    def create_container(self, spec: ContainerSpec) -> str:
        """Create an isolated, non-privileged decoy container without starting it."""
        self._validate_approved_image(spec.service_type, spec.image)
        client = self._get_client()
        network_name = self.ensure_isolated_network()

        try:
            client.images.get(spec.image)
        except ImageNotFound as exc:
            raise AppException(
                code="DECOY_IMAGE_NOT_FOUND",
                message=f"Approved decoy image '{spec.image}' is not present locally. Build or pull it first.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            ) from exc

        try:
            container = client.containers.create(
                image=spec.image,
                name=spec.container_name,
                environment=spec.environment,
                ports={f"{spec.container_port}/tcp": (spec.bind_host, spec.host_port)},
                extra_hosts={"host.docker.internal": "host-gateway"},
                network=network_name,
                detach=True,
                privileged=False,
                read_only=True,
                tmpfs={"/tmp": "rw,noexec,nosuid,nodev,size=16m"},
                cap_drop=["ALL"],
                security_opt=["no-new-privileges:true"],
                pids_limit=self.settings.decoy_pids_limit,
                nano_cpus=spec.cpu_limit_millicores * 1_000_000,
                mem_limit=f"{spec.memory_limit_mb}m",
                memswap_limit=f"{spec.memory_limit_mb}m",
                labels={
                    self.MANAGED_LABEL_KEY: self.MANAGED_LABEL_VALUE,
                    "decoy_id": spec.decoy_id,
                    "service_type": spec.service_type,
                },
            )
            return container.id
        except APIError as exc:
            raise AppException(
                code="CONTAINER_CREATE_FAILED",
                message=f"Failed to create decoy container '{spec.container_name}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def start_container(self, container_ref: str) -> ContainerInspectInfo:
        """Start a container idempotently."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            container.reload()
            if container.status != "running":
                container.start()
            return self.inspect_container(container_ref)
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_START_FAILED",
                message=f"Failed to start container '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def stop_container(self, container_ref: str, timeout: int = 10) -> ContainerInspectInfo:
        """Stop a container idempotently."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            container.reload()
            if container.status == "running":
                container.stop(timeout=timeout)
            return self.inspect_container(container_ref)
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_STOP_FAILED",
                message=f"Failed to stop container '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def restart_container(self, container_ref: str, timeout: int = 10) -> ContainerInspectInfo:
        """Restart a container."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            container.restart(timeout=timeout)
            return self.inspect_container(container_ref)
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_RESTART_FAILED",
                message=f"Failed to restart container '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def remove_container(self, container_ref: str) -> None:
        """Stop and remove a container idempotently."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            container.reload()
            if container.status == "running":
                container.stop(timeout=10)
            container.remove(force=True)
        except NotFound:
            return
        except APIError as exc:
            raise AppException(
                code="CONTAINER_REMOVE_FAILED",
                message=f"Failed to remove container '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def inspect_container(self, container_ref: str) -> ContainerInspectInfo:
        """Inspect live container metadata from Docker."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            container.reload()
            attrs = container.attrs or {}
            state = attrs.get("State", {})
            health = state.get("Health", {})
            ports = attrs.get("NetworkSettings", {}).get("Ports", {}) or {}
            host_port: Optional[int] = None
            for bindings in ports.values():
                if bindings and isinstance(bindings, list):
                    raw_port = bindings[0].get("HostPort")
                    if raw_port:
                        host_port = int(raw_port)
                        break

            return ContainerInspectInfo(
                container_id=container.id,
                container_name=container.name,
                status=container.status,
                running=bool(state.get("Running", False)),
                image=attrs.get("Config", {}).get("Image", ""),
                health_status=health.get("Status"),
                started_at=state.get("StartedAt"),
                finished_at=state.get("FinishedAt"),
                restart_count=int(attrs.get("RestartCount", 0)),
                host_port=host_port,
            )
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_INSPECT_FAILED",
                message=f"Failed to inspect container '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def list_managed_containers(self) -> List[ContainerInspectInfo]:
        """List all Docker containers managed by AH-Server."""
        client = self._get_client()
        try:
            containers = client.containers.list(
                all=True,
                filters={"label": f"{self.MANAGED_LABEL_KEY}={self.MANAGED_LABEL_VALUE}"},
            )
            return [self.inspect_container(c.id) for c in containers]
        except APIError as exc:
            raise AppException(
                code="CONTAINER_LIST_FAILED",
                message=f"Failed to list managed containers: {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def get_container_stats(self, container_ref: str) -> ContainerResourceStats:
        """Read actual CPU, memory, network I/O, and PID usage from Docker stats."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            stats: Dict[str, Any] = container.stats(stream=False)

            cpu_stats = stats.get("cpu_stats", {})
            precpu_stats = stats.get("precpu_stats", {})
            cpu_delta = cpu_stats.get("cpu_usage", {}).get("total_usage", 0) - precpu_stats.get(
                "cpu_usage", {}
            ).get("total_usage", 0)
            system_delta = cpu_stats.get("system_cpu_usage", 0) - precpu_stats.get(
                "system_cpu_usage", 0
            )
            online_cpus = cpu_stats.get("online_cpus") or len(
                cpu_stats.get("cpu_usage", {}).get("percpu_usage") or [1]
            )
            cpu_percent = 0.0
            if system_delta > 0 and cpu_delta > 0:
                cpu_percent = round((cpu_delta / system_delta) * online_cpus * 100.0, 2)

            mem_stats = stats.get("memory_stats", {})
            mem_usage = float(mem_stats.get("usage", 0))
            mem_limit = float(mem_stats.get("limit", 1))
            mem_percent = round((mem_usage / mem_limit) * 100.0, 2) if mem_limit > 0 else 0.0

            networks = stats.get("networks", {}) or {}
            rx_bytes = sum(int(net.get("rx_bytes", 0)) for net in networks.values())
            tx_bytes = sum(int(net.get("tx_bytes", 0)) for net in networks.values())
            pids = int((stats.get("pids_stats") or {}).get("current", 0))

            return ContainerResourceStats(
                cpu_percent=cpu_percent,
                memory_usage_mb=round(mem_usage / (1024 * 1024), 2),
                memory_limit_mb=round(mem_limit / (1024 * 1024), 2),
                memory_percent=mem_percent,
                network_rx_bytes=rx_bytes,
                network_tx_bytes=tx_bytes,
                pids=pids,
            )
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_STATS_FAILED",
                message=f"Failed to read container stats for '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc

    def get_container_logs(self, container_ref: str, tail: int = 100) -> str:
        """Fetch recent container stdout/stderr logs."""
        client = self._get_client()
        try:
            container = client.containers.get(container_ref)
            raw = container.logs(tail=tail, timestamps=True)
            return raw.decode("utf-8", errors="replace") if isinstance(raw, bytes) else str(raw)
        except NotFound as exc:
            raise AppException(
                code="CONTAINER_NOT_FOUND",
                message=f"Container '{container_ref}' not found in Docker",
                status_code=status.HTTP_404_NOT_FOUND,
            ) from exc
        except APIError as exc:
            raise AppException(
                code="CONTAINER_LOGS_FAILED",
                message=f"Failed to read container logs for '{container_ref}': {exc}",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            ) from exc
