import asyncio
import json
import logging
import signal
import time
import uuid
from datetime import datetime, timezone
from typing import Dict, Tuple
from aiohttp import web

from config import HttpHoneypotConfig, load_config
from ingestion_client import HttpIngestionClient

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("http-honeypot")

SENSITIVE_HEADERS = {
    "authorization",
    "cookie",
    "set-cookie",
    "x-api-key",
    "proxy-authorization",
}
ALLOWED_METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"}


class HttpMetrics:
    def __init__(self) -> None:
        self.started_at = time.monotonic()
        self.total_interactions = 0


def sanitize_headers(raw_headers) -> Dict[str, str]:
    sanitized: Dict[str, str] = {}
    for k, v in raw_headers.items():
        lower = k.lower()
        sanitized[lower] = "[REDACTED]" if lower in SENSITIVE_HEADERS else str(v)[:512]
    return sanitized


def build_synthetic_response(method: str, path: str) -> Tuple[int, str, str]:
    """
    Generate safe synthetic HTTP responses without executing submitted content.
    Returns (status_code, content_type, body_text).
    """
    if path in ("/", "/index.html"):
        return (
            200,
            "text/html",
            "<!doctype html><html><head><title>Enterprise Portal</title></head>"
            "<body><h1>Internal Service Portal</h1><p>Status: Online</p></body></html>",
        )
    if path in ("/login", "/admin", "/wp-login.php", "/admin/login"):
        if method == "POST":
            return (
                401,
                "application/json",
                json.dumps({"error": "Invalid credentials", "code": "AUTH_FAILED"}),
            )
        return (
            200,
            "text/html",
            "<!doctype html><html><head><title>Admin Sign In</title></head>"
            "<body><form method='post' action='/login'><input name='user'/>"
            "<input name='pass' type='password'/></form></body></html>",
        )
    if path in ("/api/v1/status", "/api/health"):
        return (
            200,
            "application/json",
            json.dumps({"status": "ok", "service": "api-gateway", "version": "2.4.1"}),
        )
    if path in ("/.env", "/.git/config", "/etc/passwd"):
        return (
            403,
            "application/json",
            json.dumps({"error": "Access denied", "code": "FORBIDDEN"}),
        )
    return (
        404,
        "application/json",
        json.dumps({"error": "Resource not found", "path": path[:128]}),
    )


async def handle_request(
    request: web.Request,
    config: HttpHoneypotConfig,
    ingestion: HttpIngestionClient,
    metrics: HttpMetrics,
) -> web.Response:
    started = time.perf_counter()
    peer = request.transport.get_extra_info("peername") if request.transport else None
    source_ip = str(peer[0]) if peer else (request.remote or "0.0.0.0")
    source_port = int(peer[1]) if peer and len(peer) > 1 and peer[1] else None

    method = request.method.upper()
    if method not in ALLOWED_METHODS:
        method = "GET"

    raw_bytes = await request.content.read(config.max_body_bytes)
    body_snippet = raw_bytes.decode("utf-8", errors="replace")
    headers = sanitize_headers(request.headers)
    query_params = {k: str(v)[:256] for k, v in request.query.items()}

    status_code, content_type, body_text = build_synthetic_response(method, request.path)
    latency_ms = round((time.perf_counter() - started) * 1000.0, 2)

    session_id = f"http-{uuid.uuid4().hex[:12]}"
    event_id = f"{session_id}-evt-1"
    now_iso = datetime.now(timezone.utc).isoformat()
    metrics.total_interactions += 1

    async def persist_interaction() -> None:
        created = await ingestion.create_session(
            session_id=session_id,
            source_ip=source_ip,
            source_port=source_port,
            started_at=now_iso,
        )
        if created:
            await ingestion.ingest_event(
                session_id=session_id,
                event_id=event_id,
                sequence_number=1,
                source_ip=source_ip,
                timestamp=now_iso,
                method=method,
                path=request.path[:2048],
                query_params=query_params,
                headers=headers,
                body_snippet=body_snippet,
                status_code=status_code,
                response_snippet=body_text[:2048],
                latency_ms=latency_ms,
            )
            await ingestion.close_session(
                session_id=session_id,
                status="COMPLETED",
                ended_at=datetime.now(timezone.utc).isoformat(),
            )

    asyncio.create_task(persist_interaction())

    return web.Response(
        status=status_code,
        text=body_text,
        content_type=content_type,
        headers={"Server": "nginx/1.24.0"},
    )


async def heartbeat_loop(
    config: HttpHoneypotConfig,
    ingestion: HttpIngestionClient,
    metrics: HttpMetrics,
    stop_event: asyncio.Event,
) -> None:
    while not stop_event.is_set():
        uptime = int(time.monotonic() - metrics.started_at)
        await ingestion.send_heartbeat(
            status="online",
            uptime_seconds=uptime,
            active_sessions=0,
            total_interactions=metrics.total_interactions,
        )
        try:
            await asyncio.wait_for(
                stop_event.wait(), timeout=config.heartbeat_interval_seconds
            )
        except asyncio.TimeoutError:
            continue


async def run_http_honeypot() -> None:
    cfg = load_config()
    if not cfg.internal_ingestion_secret:
        raise RuntimeError("INTERNAL_INGESTION_SECRET must be set")

    ingestion = HttpIngestionClient(cfg)
    metrics = HttpMetrics()
    stop_event = asyncio.Event()

    app = web.Application(client_max_size=cfg.max_body_bytes * 2)
    app.router.add_route(
        "*",
        "/{tail:.*}",
        lambda req: handle_request(req, cfg, ingestion, metrics),
    )

    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    site = web.TCPSite(runner, cfg.bind_host, cfg.bind_port)
    await site.start()
    logger.info(
        "HTTP Honeypot listening on %s:%d (decoyId=%s)",
        cfg.bind_host,
        cfg.bind_port,
        cfg.decoy_id,
    )

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    hb_task = asyncio.create_task(heartbeat_loop(cfg, ingestion, metrics, stop_event))
    try:
        await stop_event.wait()
    finally:
        stop_event.set()
        hb_task.cancel()
        await ingestion.send_heartbeat("offline", 0, 0, metrics.total_interactions)
        await runner.cleanup()
        await ingestion.close()


if __name__ == "__main__":
    asyncio.run(run_http_honeypot())
