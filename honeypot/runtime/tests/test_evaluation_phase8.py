import json

import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app


@pytest.fixture()
def eval_client(monkeypatch):
    monkeypatch.setenv("SOC_API_KEY", "test-soc-key")
    monkeypatch.setenv("CONSOLE_READONLY_API_KEY", "readonly-console-key")
    monkeypatch.setenv("SOC_SHARED_SECRET", "")
    monkeypatch.setenv("DECOY_RECONCILE_ON_STARTUP", "false")
    get_settings.cache_clear()
    try:
        with TestClient(app) as client:
            yield client
    finally:
        get_settings.cache_clear()


def test_scenarios_and_rule_based_evaluation_run_with_exports(eval_client: TestClient) -> None:
    admin_headers = {"x-soc-api-key": "test-soc-key"}
    ro_headers = {"x-soc-api-key": "readonly-console-key"}

    # 1. Approved scenarios list
    sc_resp = eval_client.get("/api/evaluations/scenarios", headers=ro_headers)
    assert sc_resp.status_code == 200
    scenarios = sc_resp.json()["data"]
    assert any(s["filename"] == "ssh_eval_v1.json" for s in scenarios)

    # 2. Path traversal rejected
    bad_path = eval_client.post(
        "/api/evaluations/runs",
        headers=admin_headers,
        json={"scenario_file": "../secrets.json", "target_mode": "rule_based", "run_sync": True},
    )
    assert bad_path.status_code == 400
    assert bad_path.json()["error"]["code"] == "INVALID_SCENARIO_PATH"

    # 3. Run full ssh_eval_v1.json in rule_based mode synchronously
    run_resp = eval_client.post(
        "/api/evaluations/runs",
        headers=admin_headers,
        json={"scenario_file": "ssh_eval_v1.json", "target_mode": "rule_based", "run_sync": True},
    )
    assert run_resp.status_code == 202
    run_data = run_resp.json()["data"]
    assert run_data["status"] == "completed"
    assert run_data["progress_percent"] == 100.0
    assert run_data["completed_commands"] == run_data["total_commands"] == 16
    assert run_data["state_consistency_rate"] == 1.0
    assert run_data["event_capture_completeness"] == 1.0
    assert run_data["reply_realism_score"] is None  # Human-reviewed only

    run_id = run_data["run_id"]

    # 4. Submit human realism review
    rev_resp = eval_client.patch(
        f"/api/evaluations/runs/{run_id}/realism",
        headers=admin_headers,
        json={
            "reply_realism_score": 4.5,
            "realism_notes": "Deterministic baseline consistent with Ubuntu 22.04.",
            "reviewed_by": "mtech-evaluator",
        },
    )
    assert rev_resp.status_code == 200
    assert rev_resp.json()["data"]["reply_realism_score"] == 4.5

    # 5. Export sanitized JSON and CSV datasets
    json_exp = eval_client.get(
        "/api/evaluations/datasets/export?format=json&source_kind=evaluation",
        headers=ro_headers,
    )
    assert json_exp.status_code == 200
    parsed = json.loads(json_exp.text)
    assert parsed["dataset_type"] == "ah_server_attack_patterns"
    assert parsed["session_count"] >= 3
    assert all(s["source_kind"] == "evaluation" for s in parsed["sessions"])

    csv_exp = eval_client.get(
        "/api/evaluations/datasets/export?format=csv&source_kind=evaluation",
        headers=ro_headers,
    )
    assert csv_exp.status_code == 200
    assert "session_id,source_kind,service_type" in csv_exp.text
    assert "evaluation" in csv_exp.text


def test_cowrie_baseline_unreachable_reports_failure_honestly(
    eval_client: TestClient, monkeypatch
) -> None:
    monkeypatch.setenv("COWRIE_PORT", "59999")
    get_settings.cache_clear()
    admin_headers = {"x-soc-api-key": "test-soc-key"}

    resp = eval_client.post(
        "/api/evaluations/runs",
        headers=admin_headers,
        json={"scenario_file": "ssh_eval_v1.json", "target_mode": "cowrie_baseline", "run_sync": True},
    )
    assert resp.status_code == 202
    data = resp.json()["data"]
    assert data["status"] == "failed"
    assert data["error_message"] is not None
