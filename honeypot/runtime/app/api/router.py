from fastapi import APIRouter

from app.modules.ai_engine.router import router as ai_router
from app.modules.decoys.router import heartbeat_router, router as decoys_router
from app.modules.evaluation.router import router as evaluation_router
from app.modules.events.router import (
    events_router,
    internal_events_router,
    ws_events_router,
)
from app.modules.health.router import router as health_router
from app.modules.integration.router import router as integration_router
from app.modules.runtime.router import router as runtime_router
from app.modules.sessions.router import internal_sessions_router, sessions_router

api_router = APIRouter(prefix="/api")
api_router.include_router(health_router)
api_router.include_router(runtime_router)
api_router.include_router(ai_router)
api_router.include_router(evaluation_router)
api_router.include_router(decoys_router)
api_router.include_router(heartbeat_router)
api_router.include_router(integration_router)
api_router.include_router(internal_sessions_router)
api_router.include_router(internal_events_router)
api_router.include_router(sessions_router)
api_router.include_router(events_router)
api_router.include_router(ws_events_router)
