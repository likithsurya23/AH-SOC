import asyncio
import logging
import socket
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppException
from app.core.security import audit_logger, generate_instance_token, hash_token
from app.db.models import Decoy
from app.infrastructure.docker_runtime import ContainerSpec, DockerRuntimeAdapter
from app.modules.decoys.schemas import (
    DecoyConfigUpdateRequest,
    DecoyCreateRequest,
    DecoyData,
    DecoyHealthData,
    DecoyLifecycleData,
    DecoyLogsData,
    DecoyResourcesData,
    ReconcileReportData,
)

logger = logging.getLogger("ah_server.decoys")

SERVICE_CONTAINER_PORTS: Dict[str, int] = {
    "ssh": 2222,
    "http": 8080,
    "database": 3306,
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _to_decoy_data(decoy: Decoy) -> DecoyData:
    return DecoyData(
        decoy_id=decoy.decoy_id,
        service_type=decoy.service_type,
        status=decoy.status,
        container_name=decoy.container_name,
        container_id=decoy.container_id,
        image=decoy.image,
        bind_host=decoy.bind_host,
        container_port=decoy.container_port,
        host_port=decoy.bind_port,
        responder_mode=decoy.responder_mode,
        cpu_limit_millicores=decoy.cpu_limit_millicores,
        memory_limit_mb=decoy.memory_limit_mb,
        network_mode=decoy.network_mode,
        auto_start=decoy.auto_start,
        last_reconciled_at=decoy.last_reconciled_at,
        last_error=decoy.last_error,
        created_at=decoy.created_at,
        updated_at=decoy.updated_at,
    )


def _is_host_port_free(port: int, bind_host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((bind_host, port))
            return True
        except OSError:
            return False


class DecoyRuntimeManager:
    """Coordinates SQLite decoy state, port allocation, concurrency locks, and Docker runtime."""

    def __init__(self) -> None:
        self._decoy_locks: Dict[str, asyncio.Lock] = {}
        self._port_lock = asyncio.Lock()

    def _get_lock(self, decoy_id: str) -> asyncio.Lock:
        if decoy_id not in self._decoy_locks:
            self._decoy_locks[decoy_id] = asyncio.Lock()
        return self._decoy_locks[decoy_id]

    def _build_decoy_env(
        self,
        decoy_id: str,
        service_type: str,
        container_port: int,
        responder_mode: str,
        instance_token: str,
        settings: Settings,
    ) -> Dict[str, str]:
        common_env = {
            "BACKEND_API_URL": settings.decoy_backend_api_url,
            "INTERNAL_INGESTION_SECRET": instance_token,
        }
        if service_type == "ssh":
            return {
                **common_env,
                "SSH_DECOY_ID": decoy_id,
                "SSH_BIND_HOST": "0.0.0.0",
                "SSH_BIND_PORT": str(container_port),
                "RESPONDER_MODE": responder_mode,
                "USE_SHARED_AI_SERVICE": "true",
            }
        if service_type == "http":
            return {
                **common_env,
                "HTTP_DECOY_ID": decoy_id,
                "HTTP_BIND_HOST": "0.0.0.0",
                "HTTP_BIND_PORT": str(container_port),
            }
        return {
            **common_env,
            "DB_DECOY_ID": decoy_id,
            "DB_BIND_HOST": "0.0.0.0",
            "DB_BIND_PORT": str(container_port),
        }

    async def _allocate_host_port(
        self,
        db: Session,
        requested_port: Optional[int],
        settings: Settings,
    ) -> int:
        async with self._port_lock:
            used_ports = set(db.scalars(select(Decoy.bind_port)).all())
            if requested_port is not None:
                if requested_port in used_ports or not _is_host_port_free(requested_port, settings.decoy_bind_host):
                    raise AppException(
                        code="PORT_UNAVAILABLE",
                        message=f"Host port {requested_port} is already allocated or in use",
                        status_code=status.HTTP_409_CONFLICT,
                    )
                return requested_port

            for port in range(settings.decoy_port_range_start, settings.decoy_port_range_end + 1):
                if port not in used_ports and _is_host_port_free(port, settings.decoy_bind_host):
                    return port

            raise AppException(
                code="NO_AVAILABLE_PORTS",
                message="No free host ports available in configured decoy port range",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    def _get_decoy_or_404(self, db: Session, decoy_id: str) -> Decoy:
        decoy = db.execute(select(Decoy).where(Decoy.decoy_id == decoy_id)).scalar_one_or_none()
        if decoy is None:
            raise AppException(
                code="DECOY_NOT_FOUND",
                message=f"Decoy '{decoy_id}' does not exist",
                status_code=status.HTTP_404_NOT_FOUND,
            )
        return decoy

    async def create_decoy(
        self,
        db: Session,
        payload: DecoyCreateRequest,
        settings: Settings,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyData:
        decoy_id = payload.decoy_id or f"decoy-{payload.service_type}-{uuid.uuid4().hex[:8]}"
        async with self._get_lock(decoy_id):
            existing = db.execute(
                select(Decoy).where(Decoy.decoy_id == decoy_id)
            ).scalar_one_or_none()
            if existing is not None:
                raise AppException(
                    code="DECOY_ALREADY_EXISTS",
                    message=f"Decoy '{decoy_id}' already exists",
                    status_code=status.HTTP_409_CONFLICT,
                )

            cpu_limit = payload.cpu_limit_millicores or settings.decoy_default_cpu_millicores
            mem_limit = payload.memory_limit_mb or settings.decoy_default_memory_mb
            if cpu_limit > settings.decoy_max_cpu_millicores:
                raise AppException(
                    code="INVALID_CPU_LIMIT",
                    message=f"CPU limit exceeds configured max ({settings.decoy_max_cpu_millicores}m)",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            if mem_limit > settings.decoy_max_memory_mb:
                raise AppException(
                    code="INVALID_MEMORY_LIMIT",
                    message=f"Memory limit exceeds configured max ({settings.decoy_max_memory_mb}MB)",
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            host_port = await self._allocate_host_port(db, payload.host_port, settings)
            container_port = SERVICE_CONTAINER_PORTS[payload.service_type]
            image = settings.approved_decoy_images[payload.service_type]
            container_name = f"ah-{decoy_id}"
            instance_token = generate_instance_token()
            env = self._build_decoy_env(
                decoy_id=decoy_id,
                service_type=payload.service_type,
                container_port=container_port,
                responder_mode=payload.responder_mode,
                instance_token=instance_token,
                settings=settings,
            )

            spec = ContainerSpec(
                decoy_id=decoy_id,
                service_type=payload.service_type,
                container_name=container_name,
                image=image,
                container_port=container_port,
                host_port=host_port,
                environment=env,
                cpu_limit_millicores=cpu_limit,
                memory_limit_mb=mem_limit,
                bind_host=settings.decoy_bind_host,
            )

            container_id = runtime.create_container(spec)
            initial_status = "created"
            if payload.start_immediately:
                inspect = runtime.start_container(container_id)
                initial_status = inspect.status

            decoy = Decoy(
                decoy_id=decoy_id,
                service_type=payload.service_type,
                status=initial_status,
                container_name=container_name,
                container_id=container_id,
                image=image,
                bind_host=settings.decoy_bind_host,
                container_port=container_port,
                bind_port=host_port,
                responder_mode=payload.responder_mode,
                cpu_limit_millicores=cpu_limit,
                memory_limit_mb=mem_limit,
                network_mode="isolated",
                auto_start=payload.auto_start,
                ingestion_token_hash=hash_token(instance_token),
                token_rotated_at=utc_now(),
                last_reconciled_at=utc_now(),
            )
            db.add(decoy)
            db.commit()
            db.refresh(decoy)
            logger.info("Provisioned decoy %s (%s) on port %s", decoy_id, payload.service_type, host_port)
            return _to_decoy_data(decoy)

    def list_decoys(self, db: Session) -> List[DecoyData]:
        decoys = db.scalars(select(Decoy).order_by(Decoy.created_at.desc())).all()
        return [_to_decoy_data(d) for d in decoys]

    def get_decoy(self, db: Session, decoy_id: str) -> DecoyData:
        return _to_decoy_data(self._get_decoy_or_404(db, decoy_id))

    async def update_config(
        self,
        db: Session,
        decoy_id: str,
        payload: DecoyConfigUpdateRequest,
        settings: Settings,
    ) -> DecoyData:
        async with self._get_lock(decoy_id):
            decoy = self._get_decoy_or_404(db, decoy_id)
            if payload.cpu_limit_millicores is not None:
                if payload.cpu_limit_millicores > settings.decoy_max_cpu_millicores:
                    raise AppException(
                        code="INVALID_CPU_LIMIT",
                        message=f"CPU limit exceeds configured max ({settings.decoy_max_cpu_millicores}m)",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                decoy.cpu_limit_millicores = payload.cpu_limit_millicores
            if payload.memory_limit_mb is not None:
                if payload.memory_limit_mb > settings.decoy_max_memory_mb:
                    raise AppException(
                        code="INVALID_MEMORY_LIMIT",
                        message=f"Memory limit exceeds configured max ({settings.decoy_max_memory_mb}MB)",
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                decoy.memory_limit_mb = payload.memory_limit_mb
            if payload.responder_mode is not None:
                decoy.responder_mode = payload.responder_mode
            if payload.auto_start is not None:
                decoy.auto_start = payload.auto_start

            db.commit()
            db.refresh(decoy)
            return _to_decoy_data(decoy)

    async def start_decoy(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyLifecycleData:
        async with self._get_lock(decoy_id):
            decoy = self._get_decoy_or_404(db, decoy_id)
            ref = decoy.container_id or decoy.container_name
            if not ref:
                raise AppException(
                    code="CONTAINER_NOT_PROVISIONED",
                    message=f"Decoy '{decoy_id}' has no associated container",
                    status_code=status.HTTP_409_CONFLICT,
                )
            current = runtime.inspect_container(ref)
            if current.running:
                decoy.status = current.status
                decoy.last_reconciled_at = utc_now()
                db.commit()
                db.refresh(decoy)
                return DecoyLifecycleData(decoy=_to_decoy_data(decoy), action="start", idempotent=True)

            updated = runtime.start_container(ref)
            decoy.status = updated.status
            decoy.container_id = updated.container_id
            decoy.last_error = None
            decoy.last_reconciled_at = utc_now()
            db.commit()
            db.refresh(decoy)
            logger.info("Started decoy %s", decoy_id)
            return DecoyLifecycleData(decoy=_to_decoy_data(decoy), action="start", idempotent=False)

    async def stop_decoy(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyLifecycleData:
        async with self._get_lock(decoy_id):
            decoy = self._get_decoy_or_404(db, decoy_id)
            ref = decoy.container_id or decoy.container_name
            if not ref:
                raise AppException(
                    code="CONTAINER_NOT_PROVISIONED",
                    message=f"Decoy '{decoy_id}' has no associated container",
                    status_code=status.HTTP_409_CONFLICT,
                )
            current = runtime.inspect_container(ref)
            if not current.running:
                decoy.status = current.status
                decoy.last_reconciled_at = utc_now()
                db.commit()
                db.refresh(decoy)
                return DecoyLifecycleData(decoy=_to_decoy_data(decoy), action="stop", idempotent=True)

            updated = runtime.stop_container(ref)
            decoy.status = updated.status
            decoy.last_error = None
            decoy.last_reconciled_at = utc_now()
            db.commit()
            db.refresh(decoy)
            logger.info("Stopped decoy %s", decoy_id)
            return DecoyLifecycleData(decoy=_to_decoy_data(decoy), action="stop", idempotent=False)

    async def restart_decoy(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyLifecycleData:
        async with self._get_lock(decoy_id):
            decoy = self._get_decoy_or_404(db, decoy_id)
            ref = decoy.container_id or decoy.container_name
            if not ref:
                raise AppException(
                    code="CONTAINER_NOT_PROVISIONED",
                    message=f"Decoy '{decoy_id}' has no associated container",
                    status_code=status.HTTP_409_CONFLICT,
                )
            updated = runtime.restart_container(ref)
            decoy.status = updated.status
            decoy.last_error = None
            decoy.last_reconciled_at = utc_now()
            db.commit()
            db.refresh(decoy)
            logger.info("Restarted decoy %s", decoy_id)
            return DecoyLifecycleData(decoy=_to_decoy_data(decoy), action="restart", idempotent=False)

    async def delete_decoy(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> dict:
        async with self._get_lock(decoy_id):
            decoy = db.execute(select(Decoy).where(Decoy.decoy_id == decoy_id)).scalar_one_or_none()
            if decoy is None:
                return {"decoy_id": decoy_id, "deleted": True, "idempotent": True}

            ref = decoy.container_id or decoy.container_name
            if ref:
                runtime.remove_container(ref)

            db.delete(decoy)
            db.commit()
            logger.info("Deleted decoy %s", decoy_id)
            return {"decoy_id": decoy_id, "deleted": True, "idempotent": False}

    async def rotate_decoy_token(
        self,
        db: Session,
        decoy_id: str,
    ) -> dict:
        """Rotate a decoy's instance-specific ingestion token while preserving previous hash for grace period."""
        async with self._get_lock(decoy_id):
            decoy = self._get_decoy_or_404(db, decoy_id)
            new_token = generate_instance_token()
            now = utc_now()
            decoy.previous_ingestion_token_hash = decoy.ingestion_token_hash
            decoy.ingestion_token_hash = hash_token(new_token)
            decoy.token_rotated_at = now
            db.commit()
            audit_logger.info("TOKEN_ROTATED | decoy_id=%s", decoy_id)
            return {
                "decoy_id": decoy_id,
                "ingestion_token": new_token,
                "rotated_at": now.isoformat(),
            }

    def get_decoy_health(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyHealthData:
        decoy = self._get_decoy_or_404(db, decoy_id)
        ref = decoy.container_id or decoy.container_name
        if not ref:
            raise AppException(
                code="CONTAINER_NOT_PROVISIONED",
                message=f"Decoy '{decoy_id}' has no associated container",
                status_code=status.HTTP_409_CONFLICT,
            )
        info = runtime.inspect_container(ref)
        return DecoyHealthData(
            decoy_id=decoy.decoy_id,
            db_status=decoy.status,
            docker_status=info.status,
            running=info.running,
            health_status=info.health_status,
            restart_count=info.restart_count,
            started_at=info.started_at,
            finished_at=info.finished_at,
        )

    def get_decoy_resources(
        self,
        db: Session,
        decoy_id: str,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyResourcesData:
        decoy = self._get_decoy_or_404(db, decoy_id)
        ref = decoy.container_id or decoy.container_name
        if not ref:
            raise AppException(
                code="CONTAINER_NOT_PROVISIONED",
                message=f"Decoy '{decoy_id}' has no associated container",
                status_code=status.HTTP_409_CONFLICT,
            )
        stats = runtime.get_container_stats(ref)
        return DecoyResourcesData(
            decoy_id=decoy.decoy_id,
            container_id=ref,
            cpu_percent=stats.cpu_percent,
            memory_usage_mb=stats.memory_usage_mb,
            memory_limit_mb=stats.memory_limit_mb,
            memory_percent=stats.memory_percent,
            network_rx_bytes=stats.network_rx_bytes,
            network_tx_bytes=stats.network_tx_bytes,
            pids=stats.pids,
        )

    def get_decoy_logs(
        self,
        db: Session,
        decoy_id: str,
        tail: int,
        runtime: DockerRuntimeAdapter,
    ) -> DecoyLogsData:
        decoy = self._get_decoy_or_404(db, decoy_id)
        ref = decoy.container_id or decoy.container_name
        if not ref:
            raise AppException(
                code="CONTAINER_NOT_PROVISIONED",
                message=f"Decoy '{decoy_id}' has no associated container",
                status_code=status.HTTP_409_CONFLICT,
            )
        logs = runtime.get_container_logs(ref, tail=tail)
        return DecoyLogsData(
            decoy_id=decoy.decoy_id,
            container_id=ref,
            tail=tail,
            logs=logs,
        )

    def reconcile_decoys(
        self,
        db: Session,
        runtime: DockerRuntimeAdapter,
    ) -> ReconcileReportData:
        """Reconcile SQLite decoy states with actual Docker runtime containers."""
        decoys = db.scalars(select(Decoy)).all()
        if not runtime.ping():
            logger.warning("Skipping Docker reconciliation: daemon unavailable")
            return ReconcileReportData(
                docker_reachable=False,
                checked_decoys=len(decoys),
                updated_decoys=0,
                missing_containers=0,
            )

        managed = {c.container_name.lstrip("/"): c for c in runtime.list_managed_containers()}
        updated = 0
        missing = 0
        now = utc_now()

        for decoy in decoys:
            c_name = (decoy.container_name or f"ah-{decoy.decoy_id}").lstrip("/")
            info = managed.get(c_name)
            if info is None:
                missing += 1
                if decoy.status != "missing":
                    decoy.status = "missing"
                    decoy.last_error = "Container not found during reconciliation"
                    updated += 1
            else:
                if decoy.status != info.status or decoy.container_id != info.container_id:
                    decoy.status = info.status
                    decoy.container_id = info.container_id
                    decoy.last_error = None
                    updated += 1
            decoy.last_reconciled_at = now

        db.commit()
        logger.info(
            "Reconciled %d decoys (updated=%d, missing=%d)",
            len(decoys),
            updated,
            missing,
        )
        return ReconcileReportData(
            docker_reachable=True,
            checked_decoys=len(decoys),
            updated_decoys=updated,
            missing_containers=missing,
        )


decoy_runtime_manager = DecoyRuntimeManager()
