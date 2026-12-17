import os
from dataclasses import dataclass


@dataclass(frozen=True)
class DbHoneypotConfig:
    decoy_id: str
    bind_host: str
    bind_port: int
    default_db_name: str
    backend_api_url: str
    internal_ingestion_secret: str
    heartbeat_interval_seconds: int
    max_query_length: int
    api_timeout_seconds: float
    api_max_retries: int


def load_config() -> DbHoneypotConfig:
    return DbHoneypotConfig(
        decoy_id=os.getenv("DB_DECOY_ID", "decoy-db-01").strip(),
        bind_host=os.getenv("DB_BIND_HOST", "0.0.0.0").strip(),
        bind_port=int(os.getenv("DB_BIND_PORT", "3306")),
        default_db_name=os.getenv("DB_DEFAULT_NAME", "corp_ledger").strip(),
        backend_api_url=os.getenv("BACKEND_API_URL", "http://backend:5000/api").rstrip("/"),
        internal_ingestion_secret=os.getenv("INTERNAL_INGESTION_SECRET", "").strip(),
        heartbeat_interval_seconds=max(10, int(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "30"))),
        max_query_length=max(256, int(os.getenv("DB_MAX_QUERY_LENGTH", "4096"))),
        api_timeout_seconds=float(os.getenv("API_TIMEOUT_SECONDS", "5.0")),
        api_max_retries=max(1, int(os.getenv("API_MAX_RETRIES", "3"))),
    )
