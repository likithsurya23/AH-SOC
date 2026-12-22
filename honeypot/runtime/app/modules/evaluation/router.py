from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.responses import ApiResponse, ok_response
from app.core.security import verify_console_or_soc_read, verify_soc_service_auth
from app.db.session import get_db
from app.modules.evaluation.dataset_service import (
    build_sanitized_dataset_records,
    export_dataset_csv,
    export_dataset_json,
)
from app.modules.evaluation.schemas import (
    EvaluationRunData,
    EvaluationScenarioSummary,
    EvaluationStartRequest,
    RealismReviewRequest,
)
from app.modules.evaluation.service import evaluation_manager, list_approved_scenarios

router = APIRouter(prefix="/evaluations", tags=["evaluations"])


@router.get(
    "/scenarios",
    response_model=ApiResponse[list[EvaluationScenarioSummary]],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_evaluation_scenarios(settings: Settings = Depends(get_settings)) -> dict:
    """List approved research evaluation scenarios."""
    items = list_approved_scenarios(settings)
    return ok_response([item.model_dump() for item in items])


@router.get(
    "/runs",
    response_model=ApiResponse[list[EvaluationRunData]],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_evaluation_runs(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    """List evaluation runs and comparative metrics."""
    items = evaluation_manager.list_runs(db, limit=limit)
    return ok_response([item.model_dump() for item in items])


@router.get(
    "/runs/{run_id}",
    response_model=ApiResponse[EvaluationRunData],
    dependencies=[Depends(verify_console_or_soc_read)],
)
def get_evaluation_run(run_id: str, db: Session = Depends(get_db)) -> dict:
    """Get details and metrics for a single evaluation run."""
    data = evaluation_manager.get_run(db, run_id)
    return ok_response(data.model_dump())


@router.post(
    "/runs",
    response_model=ApiResponse[EvaluationRunData],
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(verify_soc_service_auth)],
)
async def start_evaluation_run(
    payload: EvaluationStartRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Start an isolated evaluation run for an approved scenario and target mode."""
    data = await evaluation_manager.start_run(db, payload, settings)
    return ok_response(data.model_dump())


@router.post(
    "/runs/{run_id}/cancel",
    response_model=ApiResponse[EvaluationRunData],
    dependencies=[Depends(verify_soc_service_auth)],
)
def cancel_evaluation_run(run_id: str, db: Session = Depends(get_db)) -> dict:
    """Cancel an active evaluation run."""
    data = evaluation_manager.cancel_run(db, run_id)
    return ok_response(data.model_dump())


@router.patch(
    "/runs/{run_id}/realism",
    response_model=ApiResponse[EvaluationRunData],
    dependencies=[Depends(verify_soc_service_auth)],
)
def review_evaluation_realism(
    run_id: str,
    payload: RealismReviewRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    """Record human-reviewed realism score (1.0-5.0) for an evaluation run."""
    data = evaluation_manager.submit_realism_review(db, run_id, payload, settings)
    return ok_response(data.model_dump())


@router.get(
    "/datasets/export",
    dependencies=[Depends(verify_console_or_soc_read)],
)
def export_attack_pattern_dataset(
    format: Literal["json", "csv"] = "json",
    source_kind: Optional[str] = Query(default="all"),
    service_type: Optional[str] = Query(default="all"),
    limit: int = Query(default=200, ge=1, le=2000),
    db: Session = Depends(get_db),
) -> Response:
    """Export sanitized chronological attack pattern datasets as JSON or CSV."""
    records = build_sanitized_dataset_records(
        db=db,
        source_kind=source_kind,
        service_type=service_type,
        limit=limit,
    )
    if format == "csv":
        csv_body = export_dataset_csv(records)
        return Response(
            content=csv_body,
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="ah_attack_patterns.csv"'},
        )
    json_body = export_dataset_json(records, source_kind=source_kind or "all")
    return Response(
        content=json_body,
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="ah_attack_patterns.json"'},
    )
