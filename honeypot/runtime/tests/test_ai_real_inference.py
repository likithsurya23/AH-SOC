from pathlib import Path
import uuid

import pytest
from fastapi.testclient import TestClient

from app.core.config import HONEYPOT_ROOT, get_settings
from app.main import app
from app.modules.ai_engine.worker import ai_worker

LOCAL_QWEN_DIR = HONEYPOT_ROOT / "storage" / "models" / "Qwen2.5-1.5B-Instruct"


@pytest.mark.skipif(
    not LOCAL_QWEN_DIR.is_dir(),
    reason="Local Qwen2.5-1.5B-Instruct weights not present in honeypot/storage/models/",
)
def test_real_local_qwen_ssh_inference(monkeypatch) -> None:
    """Validate real offline Hugging Face model loading and SSH inference without mocking."""
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("INTERNAL_INGESTION_SECRET", "test-internal-secret")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    monkeypatch.setenv("AI_LOCAL_FILES_ONLY", "true")
    get_settings.cache_clear()

    admin_headers = {"x-soc-api-key": "test-soc-key"}
    internal_headers = {"x-internal-token": "test-internal-secret"}
    sess_id = f"sess-real-ai-{uuid.uuid4().hex[:8]}"

    # Configure bounded token budget & timeout suitable for CPU verification
    ai_worker.max_new_tokens = 48
    ai_worker.timeout_seconds = 60.0
    ai_worker.local_files_only = True

    try:
        with TestClient(app) as client:
            # 1. Load model from local storage/models/Qwen2.5-1.5B-Instruct
            load_resp = client.post(
                "/api/ai/model/load",
                headers=admin_headers,
                json={"model_id": "Qwen/Qwen2.5-1.5B-Instruct"},
            )
            assert load_resp.status_code == 200
            status_data = load_resp.json()["data"]
            assert status_data["model_loaded"] is True
            assert status_data["status"] == "ready"
            assert status_data["load_error"] is None
            print(
                f"\n[REAL MODEL LOAD] model={status_data['model_id']} "
                f"device={status_data['device']} load_time={status_data['load_time_seconds']}s "
                f"rss_mb={status_data['process_rss_mb']}"
            )

            # 2. Session context & synthetic filesystem consistency (cd /var/log)
            r_cd = client.post(
                "/api/ai/respond",
                headers=internal_headers,
                json={
                    "session_id": sess_id,
                    "username": "root",
                    "command": "cd /var/log",
                    "responder_mode": "llm_with_validation",
                },
            )
            assert r_cd.status_code == 200
            assert r_cd.json()["data"]["working_directory"] == "/var/log"

            # 3. Real LLM generation with StateValidator (uname -a)
            r_uname = client.post(
                "/api/ai/respond",
                headers=internal_headers,
                json={
                    "session_id": sess_id,
                    "username": "root",
                    "command": "uname -a",
                    "responder_mode": "llm_with_validation",
                },
            )
            assert r_uname.status_code == 200
            uname_data = r_uname.json()["data"]
            assert uname_data["latency_ms"] > 0
            assert "Linux" in uname_data["output"]
            print(
                f"[REAL INFERENCE uname -a] latency_ms={uname_data['latency_ms']} "
                f"val_status={uname_data['validation_status']} "
                f"fallback={uname_data['fallback_triggered']} "
                f"output={uname_data['output'].strip()!r}"
            )

            # 4. Real LLM generation in /var/log (ls)
            r_ls = client.post(
                "/api/ai/respond",
                headers=internal_headers,
                json={
                    "session_id": sess_id,
                    "username": "root",
                    "command": "ls",
                    "responder_mode": "llm_with_validation",
                },
            )
            assert r_ls.status_code == 200
            ls_data = r_ls.json()["data"]
            assert ls_data["latency_ms"] > 0
            print(
                f"[REAL INFERENCE ls] latency_ms={ls_data['latency_ms']} "
                f"val_status={ls_data['validation_status']} "
                f"fallback={ls_data['fallback_triggered']} "
                f"output={ls_data['output'].strip()!r}"
            )

            # 5. Metrics reflect actual worker inferences
            metrics_resp = client.get("/api/ai/metrics", headers=admin_headers)
            assert metrics_resp.status_code == 200
            m = metrics_resp.json()["data"]
            assert m["worker_inferences_total"] >= 3
            assert m["worker_average_latency_ms"] > 0
            print(
                f"[AI METRICS] total={m['worker_inferences_total']} "
                f"fallbacks={m['worker_fallbacks_total']} "
                f"contradictions={m['worker_contradictions_total']} "
                f"avg_latency_ms={m['worker_average_latency_ms']}"
            )

            # 6. Unload model cleanly
            unload_resp = client.post("/api/ai/model/unload", headers=admin_headers)
            assert unload_resp.status_code == 200
            assert unload_resp.json()["data"]["model_loaded"] is False
    finally:
        ai_worker._model = None
        ai_worker._tokenizer = None
        get_settings.cache_clear()
