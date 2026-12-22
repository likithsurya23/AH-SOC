import os
from dataclasses import dataclass

VALID_RESPONDER_MODES = ("rule_based", "llm_no_validation", "llm_with_validation")


@dataclass(frozen=True)
class HoneypotConfig:
    decoy_id: str
    bind_host: str
    bind_port: int
    host_key_path: str
    backend_api_url: str
    internal_ingestion_secret: str
    heartbeat_interval_seconds: int
    max_session_events: int
    max_line_length: int
    api_timeout_seconds: float
    api_max_retries: int
    responder_mode: str
    llm_model_id: str
    llm_model_revision: str
    llm_max_new_tokens: int
    llm_temperature: float
    llm_timeout_seconds: float
    llm_local_files_only: bool
    use_shared_ai_service: bool


def load_config() -> HoneypotConfig:
    mode = os.getenv("RESPONDER_MODE", "rule_based").strip()
    if mode not in VALID_RESPONDER_MODES:
        mode = "rule_based"

    return HoneypotConfig(
        decoy_id=os.getenv("SSH_DECOY_ID", "decoy-ssh-01").strip(),
        bind_host=os.getenv("SSH_BIND_HOST", "0.0.0.0").strip(),
        bind_port=int(os.getenv("SSH_BIND_PORT", "2222")),
        host_key_path=os.getenv("SSH_HOST_KEY_PATH", "/tmp/ssh_host_ed25519_key").strip(),
        backend_api_url=os.getenv("BACKEND_API_URL", "http://backend:8000/api").rstrip("/"),
        internal_ingestion_secret=os.getenv("INTERNAL_INGESTION_SECRET", "").strip(),
        heartbeat_interval_seconds=max(10, int(os.getenv("HEARTBEAT_INTERVAL_SECONDS", "30"))),
        max_session_events=max(1, int(os.getenv("MAX_SESSION_EVENTS", "200"))),
        max_line_length=max(64, int(os.getenv("MAX_LINE_LENGTH", "1024"))),
        api_timeout_seconds=float(os.getenv("API_TIMEOUT_SECONDS", "5.0")),
        api_max_retries=max(1, int(os.getenv("API_MAX_RETRIES", "3"))),
        responder_mode=mode,
        llm_model_id=os.getenv("LLM_MODEL_ID", "Qwen/Qwen2.5-Coder-3B-Instruct").strip(),
        llm_model_revision=os.getenv("LLM_MODEL_REVISION", "main").strip(),
        llm_max_new_tokens=max(16, int(os.getenv("LLM_MAX_NEW_TOKENS", "128"))),
        llm_temperature=max(0.0, min(1.5, float(os.getenv("LLM_TEMPERATURE", "0.2")))),
        llm_timeout_seconds=max(1.0, float(os.getenv("LLM_TIMEOUT_SECONDS", "8.0"))),
        llm_local_files_only=os.getenv("LLM_LOCAL_FILES_ONLY", "false").strip().lower() == "true",
        use_shared_ai_service=os.getenv("USE_SHARED_AI_SERVICE", "true").strip().lower() == "true",
    )
