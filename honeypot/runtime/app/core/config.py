from functools import lru_cache
from pathlib import Path
from typing import Dict, List

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[4]
HONEYPOT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    """Centralized configuration for the AH-Server FastAPI engine."""

    app_name: str = "AH-Server Engine"
    app_version: str = "0.3.0"
    app_env: str = "development"

    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    log_level: str = "INFO"

    database_url: str = f"sqlite:///{(HONEYPOT_ROOT / 'storage' / 'data' / 'ah_server.db').as_posix()}"
    internal_ingestion_secret: str = ""
    internal_ingestion_secret_previous: str = ""
    cors_origins: str = "http://localhost:3000"

    storage_dir: Path = HONEYPOT_ROOT / "storage"
    honeypot_dir: Path = HONEYPOT_ROOT / "decoys"
    evaluation_dir: Path = HONEYPOT_ROOT / "evaluation"

    # Docker Decoy Runtime Engine settings
    decoy_bind_host: str = "127.0.0.1"
    decoy_network_name: str = "ah-decoy-isolated"
    decoy_network_internal: bool = False
    decoy_ssh_image: str = "ah-honeypot-ssh:latest"
    decoy_http_image: str = "ah-honeypot-http:latest"
    decoy_database_image: str = "ah-honeypot-database:latest"
    decoy_port_range_start: int = 22000
    decoy_port_range_end: int = 22999
    decoy_default_cpu_millicores: int = 500
    decoy_max_cpu_millicores: int = 2000
    decoy_default_memory_mb: int = 256
    decoy_max_memory_mb: int = 1024
    decoy_pids_limit: int = 128
    decoy_backend_api_url: str = "http://host.docker.internal:8000/api"
    decoy_reconcile_on_startup: bool = True

    # Interaction Capture, Redaction & Retention settings
    event_max_field_chars: int = 4096
    event_max_payload_bytes: int = 16384
    event_retention_days: int = 30

    # Hugging Face AI Engine settings (SSH adaptive inference)
    ai_enabled: bool = True
    ai_auto_load_on_startup: bool = False
    ai_default_model_id: str = "Qwen/Qwen2.5-1.5B-Instruct"
    ai_model_revision: str = "main"
    ai_approved_models: str = "Qwen/Qwen2.5-1.5B-Instruct,Qwen/Qwen2.5-Coder-3B-Instruct"
    ai_local_files_only: bool = True
    ai_device: str = "auto"
    ai_cpu_int8_quantize: bool = False
    ai_max_new_tokens: int = 32
    ai_temperature: float = 0.0
    ai_inference_timeout_seconds: float = 30.0
    ai_max_concurrent_inferences: int = 2
    hf_token: str = ""

    # Research Evaluation & Isolated Cowrie Baseline settings
    cowrie_host: str = "127.0.0.1"
    cowrie_port: int = 2223
    cowrie_username: str = "root"
    cowrie_password: str = "toor"
    cowrie_command_timeout_seconds: float = 10.0

    # Service-to-service authentication & future bidirectional SOC integration
    soc_sync_enabled: bool = False
    soc_backend_url: str = ""
    soc_api_key: str = ""
    soc_api_key_previous: str = ""
    soc_shared_secret: str = ""
    soc_shared_secret_previous: str = ""
    console_readonly_api_key: str = ""
    ws_ticket_secret: str = ""
    ws_ticket_ttl_seconds: int = 60
    soc_request_timeout_seconds: float = 5.0
    soc_signature_ttl_seconds: int = 300
    soc_heartbeat_interval_seconds: int = 30
    soc_sync_interval_seconds: int = 10
    soc_sync_batch_size: int = 50
    soc_sync_max_retries: int = 10
    soc_tls_verify: bool = True

    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(HONEYPOT_ROOT / ".env"), ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def approved_decoy_images(self) -> Dict[str, str]:
        """Approved container images by decoy service type (Cowrie excluded as baseline)."""
        return {
            "ssh": self.decoy_ssh_image,
            "http": self.decoy_http_image,
            "database": self.decoy_database_image,
        }

    @property
    def approved_ai_models_list(self) -> List[str]:
        return [m.strip() for m in self.ai_approved_models.split(",") if m.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
