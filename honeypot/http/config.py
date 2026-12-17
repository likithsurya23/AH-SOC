import os
from dataclasses import dataclass


@dataclass(frozen=True)
class HttpHoneypotConfig:
    decoy_id: str
    bind_host: str
    bind_port: int
    backend_api_url: str
    internal_ingestion_secret: str
    heartbeat_interval_seconds: int
    max_body_bytes: int
    api_timeout_seconds: float
    api_max_retries: int


def load_config() -> HttpHoneypotConfig:
    return HttpHoneypotConfig(
        decoy_id=os.getenv("HTTP_DECOY_ID", "decoy-http-01").strip(),
        bind_host=os.getenv("HTTP_BIND_HOST", "0.0.0.0").strip(),
        bind_port=int(os.getenv("HTTP_BIND_PORT", "8080")),
        backend_api_url=os.getenv("BACKEND_API_URL", "http://backend:5000/api").rstrip("/"),
        internal_ingestion_secret=os.getenv("INTERNAL_INGESTION_SECRET", "").strip(),
        heartbeat_interval_seconds=max(10, int(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "30"))),
        max_body_bytes=max(256, int(os.getenv("HTTP_MAX_BODY_BYTES", "4096"))),
        api_timeout_seconds=float(os.getenv("API_TIMEOUT_SECONDS", "5.0")),
        api_max_retries=max(1, int(os.getenv("API_MAX_RETRIES", "3"))),
    )
