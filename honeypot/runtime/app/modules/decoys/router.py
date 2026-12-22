import hmac
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Header, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.core.responses import ApiResponse, ok_response
from app.core.security import hash_token, verify_console_or_soc_read, verify_soc_service_auth
from app.db.models import Decoy
from app.db.session import get_db
from app.infrastructure.docker_runtime import DockerRuntimeAdapter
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
from app.modules.decoys.service import decoy_runtime_manager

router = APIRouter(
    prefix="/decoys",
    tags=["decoys"],
)


def get_docker_runtime(settings: Settings = Depends(get_settings)) -> DockerRuntimeAdapter:
    return DockerRuntimeAdapter(settings)


@router.post(
    "",
    response_model=ApiResponse[DecoyData],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_soc_service_auth)],
)
async def create_decoy(
    payload: DecoyCreateRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Create a new isolated decoy container and persist its configuration."""
    data = await decoy_runtime_manager.create_decoy(db, payload, settings, runtime)
    return ok_response(data.model_dump())


@router.get(
    "",
    response_model=ApiResponse[list[DecoyData]],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def list_decoys(db: Session = Depends(get_db)) -> dict:
    """List all managed decoys and their persisted runtime states."""
    items = decoy_runtime_manager.list_decoys(db)
    return ok_response([item.model_dump() for item in items])


@router.post(
    "/reconcile",
    response_model=ApiResponse[ReconcileReportData],
    dependencies=[Depends(verify_soc_service_auth)],
)
def reconcile_decoys(
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Reconcile SQLite decoy states with actual Docker containers."""
    report = decoy_runtime_manager.reconcile_decoys(db, runtime)
    return ok_response(report.model_dump())


@router.get(
    "/{decoy_id}",
    response_model=ApiResponse[DecoyData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_decoy(decoy_id: str, db: Session = Depends(get_db)) -> dict:
    """Get a single decoy's configuration and lifecycle state."""
    data = decoy_runtime_manager.get_decoy(db, decoy_id)
    return ok_response(data.model_dump())


@router.patch(
    "/{decoy_id}/config",
    response_model=ApiResponse[DecoyData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def update_decoy_config(
    decoy_id: str,
    payload: DecoyConfigUpdateRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Update validated decoy configuration parameters."""
    data = await decoy_runtime_manager.update_config(db, decoy_id, payload, settings)
    return ok_response(data.model_dump())


@router.post(
    "/{decoy_id}/start",
    response_model=ApiResponse[DecoyLifecycleData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def start_decoy(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Start a decoy container idempotently."""
    data = await decoy_runtime_manager.start_decoy(db, decoy_id, runtime)
    return ok_response(data.model_dump())


@router.post(
    "/{decoy_id}/stop",
    response_model=ApiResponse[DecoyLifecycleData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def stop_decoy(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Stop a decoy container idempotently."""
    data = await decoy_runtime_manager.stop_decoy(db, decoy_id, runtime)
    return ok_response(data.model_dump())


@router.post(
    "/{decoy_id}/restart",
    response_model=ApiResponse[DecoyLifecycleData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def restart_decoy(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Restart a decoy container."""
    data = await decoy_runtime_manager.restart_decoy(db, decoy_id, runtime)
    return ok_response(data.model_dump())


@router.delete(
    "/{decoy_id}",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def delete_decoy(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Idempotently stop, remove, and delete a decoy instance."""
    data = await decoy_runtime_manager.delete_decoy(db, decoy_id, runtime)
    return ok_response(data)


@router.post(
    "/{decoy_id}/rotate-token",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def rotate_decoy_ingestion_token(
    decoy_id: str,
    db: Session = Depends(get_db),
) -> dict:
    """Rotate a decoy's instance-specific ingestion token."""
    data = await decoy_runtime_manager.rotate_decoy_token(db, decoy_id)
    return ok_response(data)


@router.get(
    "/{decoy_id}/health",
    response_model=ApiResponse[DecoyHealthData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_decoy_health(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Inspect live Docker container health for a decoy."""
    data = decoy_runtime_manager.get_decoy_health(db, decoy_id, runtime)
    return ok_response(data.model_dump())


@router.get(
    "/{decoy_id}/resources",
    response_model=ApiResponse[DecoyResourcesData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_decoy_resources(
    decoy_id: str,
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Read live Docker CPU, memory, network, and PID metrics for a decoy."""
    data = decoy_runtime_manager.get_decoy_resources(db, decoy_id, runtime)
    return ok_response(data.model_dump())


@router.get(
    "/{decoy_id}/logs",
    response_model=ApiResponse[DecoyLogsData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_decoy_logs(
    decoy_id: str,
    tail: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Fetch recent Docker container logs for a decoy."""
    data = decoy_runtime_manager.get_decoy_logs(db, decoy_id, tail, runtime)
    return ok_response(data.model_dump())


heartbeat_router = APIRouter(prefix="/decoys", tags=["decoys-heartbeat"])


class DecoyHeartbeatRequest(BaseModel):
    status: str = "running"
    uptimeSeconds: int = 0
    activeSessionsCount: int = 0
    totalInteractionsCount: int = 0


@heartbeat_router.post("/{decoy_id}/heartbeat", response_model=ApiResponse[dict])
def record_decoy_heartbeat(
    decoy_id: str,
    payload: DecoyHeartbeatRequest,
    x_internal_token: Optional[str] = Header(default=None, alias="x-internal-token"),
    x_decoy_heartbeat_token: Optional[str] = Header(default=None, alias="x-decoy-heartbeat-token"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Record decoy heartbeat using internal token authentication."""
    decoy = db.execute(select(Decoy).where(Decoy.decoy_id == decoy_id)).scalar_one_or_none()
    provided = x_decoy_heartbeat_token or x_internal_token or ""
    token_valid = False
    if decoy is not None and decoy.ingestion_token_hash and provided:
        cand_hash = hash_token(provided)
        if hmac.compare_digest(cand_hash, decoy.ingestion_token_hash) or (
            decoy.previous_ingestion_token_hash
            and hmac.compare_digest(cand_hash, decoy.previous_ingestion_token_hash)
        ):
            token_valid = True

    if not token_valid:
        expected = settings.internal_ingestion_secret
        prev = settings.internal_ingestion_secret_previous
        if not ((expected and hmac.compare_digest(provided, expected)) or (prev and hmac.compare_digest(provided, prev))):
            raise AppException(
                code="UNAUTHORIZED_HEARTBEAT_TOKEN",
                message="Invalid or missing decoy heartbeat token",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

    if decoy is not None:
        decoy.last_heartbeat_at = datetime.now(timezone.utc)
        decoy.status = payload.status
        db.commit()

    return ok_response({"decoy_id": decoy_id, "recorded": True})
