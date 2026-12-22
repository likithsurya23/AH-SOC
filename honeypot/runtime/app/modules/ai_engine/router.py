from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.responses import ApiResponse, ok_response
from app.core.security import (
    verify_console_or_soc_read,
    verify_internal_token,
    verify_soc_service_auth,
)
from app.db.session import get_db
from app.modules.ai_engine.schemas import (
    AiConfigData,
    AiConfigUpdateRequest,
    AiMetricsData,
    AiModelLoadRequest,
    AiRespondData,
    AiRespondRequest,
    AiStatusData,
)
from app.modules.ai_engine.worker import ai_worker

router = APIRouter(prefix="/ai", tags=["ai-engine"])


@router.get(
    "/status",
    response_model=ApiResponse[AiStatusData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_ai_status() -> dict:
    """Return live AI worker status, model state, device, and approved models."""
    return ok_response(ai_worker.get_status().model_dump())


@router.get(
    "/health",
    response_model=ApiResponse[dict],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_ai_health() -> dict:
    """Return AI worker health indicating whether LLM inference or rule-based fallback is active."""
    st = ai_worker.get_status()
    return ok_response(
        {
            "status": st.status,
            "model_loaded": st.model_loaded,
            "fallback_available": True,
            "model_id": st.model_id,
            "load_error": st.load_error,
        }
    )


@router.get(
    "/config",
    response_model=ApiResponse[AiConfigData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_ai_config() -> dict:
    """Return current AI engine configuration."""
    return ok_response(ai_worker.get_config().model_dump())


@router.patch(
    "/config",
    response_model=ApiResponse[AiConfigData],
    dependencies=[Depends(verify_soc_service_auth)],
)
def update_ai_config(payload: AiConfigUpdateRequest) -> dict:
    """Update validated AI engine configuration (approved models only)."""
    return ok_response(ai_worker.update_config(payload).model_dump())


@router.post(
    "/model/load",
    response_model=ApiResponse[AiStatusData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def load_ai_model(payload: AiModelLoadRequest = AiModelLoadRequest()) -> dict:
    """Load an approved Hugging Face model into the local inference worker."""
    status_data = await ai_worker.load_model(
        model_id=payload.model_id,
        revision=payload.revision,
    )
    return ok_response(status_data.model_dump())


@router.post(
    "/model/unload",
    response_model=ApiResponse[AiStatusData],
    dependencies=[Depends(verify_soc_service_auth)],
)
async def unload_ai_model() -> dict:
    """Unload the active Hugging Face model from memory."""
    status_data = await ai_worker.unload_model()
    return ok_response(status_data.model_dump())


@router.get(
    "/metrics",
    response_model=ApiResponse[AiMetricsData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_ai_metrics(db: Session = Depends(get_db)) -> dict:
    """Return live AI worker counters and persisted SSH event inference metrics."""
    return ok_response(ai_worker.get_metrics(db).model_dump())


@router.post(
    "/respond",
    response_model=ApiResponse[AiRespondData],
    dependencies=[Depends(verify_internal_token)],
)
async def generate_ssh_response(payload: AiRespondRequest) -> dict:
    """Internal SSH adaptive inference endpoint with state validation and rule-based fallback."""
    result = await ai_worker.respond_ssh(payload)
    return ok_response(result.model_dump())
