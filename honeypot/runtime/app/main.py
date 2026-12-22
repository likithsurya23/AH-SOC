import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_router
from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.infrastructure.docker_runtime import DockerRuntimeAdapter
from app.modules.ai_engine.worker import ai_worker
from app.modules.decoys.service import decoy_runtime_manager
from app.modules.health.router import router as health_router
from app.modules.integration.sync_worker import soc_coordinator
from app.modules.runtime.service import get_or_create_server_identity

settings = get_settings()
configure_logging(settings.log_level, json_logs=(settings.app_env == "production"))
logger = logging.getLogger("ah_server.main")


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Initialize local SQLite database, storage directories, and persistent server ID."""
    init_db()
    with SessionLocal() as db:
        identity = get_or_create_server_identity(db, settings)
        if settings.decoy_reconcile_on_startup:
            decoy_runtime_manager.reconcile_decoys(db, DockerRuntimeAdapter(settings))
        logger.info(
            "AH-Server started (server_id=%s, env=%s, soc_sync=%s)",
            identity.server_id,
            settings.app_env,
            settings.soc_sync_enabled,
        )
    ai_load_task = None
    if settings.ai_enabled and settings.ai_auto_load_on_startup:
        ai_load_task = asyncio.create_task(ai_worker.load_model())
    await soc_coordinator.start()
    yield
    if ai_load_task is not None and not ai_load_task.done():
        ai_load_task.cancel()
    await soc_coordinator.stop()
    logger.info("AH-Server shutting down")


def create_app() -> FastAPI:
    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="FastAPI server engine for Adaptive Honeypot Server",
        lifespan=lifespan,
    )

    register_exception_handlers(application)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Content-Type",
            "x-soc-api-key",
            "x-soc-timestamp",
            "x-soc-signature",
            "x-internal-token",
            "x-decoy-id",
            "x-decoy-heartbeat-token",
        ],
    )

    @application.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    application.include_router(health_router)
    application.include_router(api_router)
    return application


app = create_app()
