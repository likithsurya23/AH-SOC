from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.responses import ApiResponse, ok_response
from app.core.security import (
    issue_ws_ticket,
    verify_console_or_soc_read,
    verify_soc_service_auth,
)
from app.db.session import get_db
from app.infrastructure.docker_runtime import DockerRuntimeAdapter
from app.modules.decoys.router import get_docker_runtime
from app.modules.integration.control_service import (
    execute_remote_control,
    list_control_history,
)
from app.modules.integration.schemas import (
    RemoteControlHistoryItem,
    RemoteControlRequestPayload,
    RemoteControlResultData,
    SocAuthVerifyData,
    SocConnectivityData,
)
from app.modules.integration.service import get_soc_connectivity_status
from app.modules.integration.sync_worker import (
    process_sync_batch,
    register_with_soc,
    send_soc_heartbeat,
)
from app.modules.runtime.service import get_or_create_server_identity

router = APIRouter(prefix="/integration/soc", tags=["integration"])


@router.get(
    "/status",
    response_model=ApiResponse[SocConnectivityData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
async def soc_connectivity_status(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Report SOC backend connectivity, registration state, and local sync queue metrics."""
    data = await get_soc_connectivity_status(db, settings)
    return ok_response(data.model_dump())


@router.post(
    "/ws-ticket",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def create_ws_ticket(settings: Settings = Depends(get_settings)) -> dict:
    """Issue a short-lived ephemeral WebSocket ticket for authenticated console clients."""
    ticket, ttl_seconds = issue_ws_ticket(settings)
    return ok_response({"ticket": ticket, "expires_in_seconds": ttl_seconds})


@router.get("/verify", response_model=ApiResponse[SocAuthVerifyData])
def verify_soc_connection(
    auth_info: dict[str, str] = Depends(verify_soc_service_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Protected endpoint verifying service-to-service authentication from the SOC backend."""
    identity = get_or_create_server_identity(db, settings)
    payload = SocAuthVerifyData(
        authenticated=True,
        auth_mode=auth_info["auth_mode"],
        server_id=identity.server_id,
    )
    return ok_response(payload.model_dump())


@router.post(
    "/register",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def trigger_soc_registration(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Register this AH-Server instance with the configured SOC backend."""
    res = await register_with_soc(db, settings)
    return ok_response(res)


@router.post(
    "/heartbeat",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def trigger_soc_heartbeat(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Send an immediate health and resource heartbeat to the SOC backend."""
    res = await send_soc_heartbeat(db, settings)
    return ok_response(res)


@router.post(
    "/sync",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def trigger_soc_sync(
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Flush a batch of pending transactional outbox items to the SOC backend."""
    res = await process_sync_batch(db, settings)
    return ok_response(res)


@router.post(
    "/control",
    response_model=ApiResponse[RemoteControlResultData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def execute_soc_control_command(
    payload: RemoteControlRequestPayload,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    runtime: DockerRuntimeAdapter = Depends(get_docker_runtime),
) -> dict:
    """Execute an allowlisted, expiration-checked, idempotent remote control command."""
    res = await execute_remote_control(db, payload, settings, runtime)
    return ok_response(res.model_dump())


@router.get(
    "/control/history",
    response_model=ApiResponse[list[RemoteControlHistoryItem]],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_control_history(
    limit: int = Query(default=30, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    """Return recent remote control request executions (read-only)."""
    items = list_control_history(db, limit=limit)
    return ok_response([item.model_dump() for item in items])
