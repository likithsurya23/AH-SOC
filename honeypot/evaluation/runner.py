"""
Repeatable Research Evaluation & Cowrie Baseline Comparison Runner.

Executes version-controlled SSH evaluation scenarios against configured
honeypot targets (rule_based, llm_no_validation, llm_with_validation,
cowrie_baseline), resets synthetic state between independent sessions,
measures actual latency and state contradictions, persists sessions/events
under sourceKind="evaluation", and records aggregate metrics in evaluationRuns.

Realism scores (replyRealismScore) are intentionally left null so they are
only populated through human-reviewed scoring via PATCH /api/evaluations/:runId/realism.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import os
import re
import statistics
import sys
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import asyncssh
import httpx

HONEYPOT_ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = HONEYPOT_ROOT.parent
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from honeypot.decoys.ssh.filesystem import SyntheticFilesystem  # noqa: E402
from honeypot.decoys.ssh.responder import RuleBasedResponder  # noqa: E402
from honeypot.decoys.ssh.validator import StateValidator  # noqa: E402

ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")
PROMPT_RE = re.compile(r"(?:^|\r?\n)[^\r\n]*[#$]\s*$")


@dataclass
class CommandMeasurement:
    command: str
    output: str
    latency_ms: float
    timed_out: bool
    contradiction_detected: bool
    validation_checked: bool
    validation_passed: Optional[bool]
    fallback_triggered: bool
    working_directory: str
    expected_outcome: str


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def strip_ansi(text: str) -> str:
    return ANSI_ESCAPE_RE.sub("", text).replace("\r\n", "\n").replace("\r", "\n")


def compute_percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    sorted_vals = sorted(values)
    if len(sorted_vals) == 1:
        return float(sorted_vals[0])
    rank = (pct / 100.0) * (len(sorted_vals) - 1)
    low = math.floor(rank)
    high = math.ceil(rank)
    if low == high:
        return float(sorted_vals[low])
    weight = rank - low
    return float(sorted_vals[low] * (1.0 - weight) + sorted_vals[high] * weight)


def clean_command_output(raw: str, command: str) -> str:
    text = strip_ansi(raw)
    lines = text.split("\n")
    # Remove echoed command if present as first line
    if lines and lines[0].strip() == command.strip():
        lines = lines[1:]
    # Remove trailing shell prompt line
    if lines and PROMPT_RE.search(lines[-1]):
        lines = lines[:-1]
    return "\n".join(lines).strip()


async def read_until_prompt(
    stdout: asyncssh.SSHReader[str],
    timeout_seconds: float,
) -> Tuple[str, bool]:
    """Read SSH stream until a shell prompt appears or timeout expires."""
    buffer: List[str] = []
    deadline = time.perf_counter() + timeout_seconds
    while True:
        remaining = deadline - time.perf_counter()
        if remaining <= 0:
            return "".join(buffer), True
        try:
            chunk = await asyncio.wait_for(stdout.read(4096), timeout=min(remaining, 0.25))
            if not chunk:
                return "".join(buffer), False
            buffer.append(chunk)
            joined = strip_ansi("".join(buffer))
            if PROMPT_RE.search(joined):
                return "".join(buffer), False
        except asyncio.TimeoutError:
            joined = strip_ansi("".join(buffer))
            if PROMPT_RE.search(joined):
                return "".join(buffer), False
            continue


async def run_ssh_scenario(
    host: str,
    port: int,
    username: str,
    password: str,
    scenario: Dict[str, Any],
    configuration: str,
    timeout_seconds: float,
) -> Tuple[List[CommandMeasurement], str]:
    """
    Open a fresh SSH connection for one scenario so synthetic state is reset,
    execute all commands sequentially, and evaluate each response against a
    shadow authoritative RuleBasedResponder + StateValidator.
    """
    shadow_responder = RuleBasedResponder(username=username)
    shadow_fs = shadow_responder.fs

    measurements: List[CommandMeasurement] = []
    conn_error = ""

    try:
        async with asyncssh.connect(
            host,
            port=port,
            username=username,
            password=password,
            known_hosts=None,
            connect_timeout=min(timeout_seconds, 10.0),
        ) as conn:
            process = await conn.create_process(term_type="xterm", encoding="utf-8")
            # Consume initial banner & prompt
            await read_until_prompt(process.stdout, timeout_seconds=min(timeout_seconds, 5.0))

            for cmd in scenario.get("commands", []):
                rule_output, rule_code, _should_exit = shadow_responder._run_rule_based(cmd)
                start = time.perf_counter()
                process.stdin.write(cmd + "\n")
                raw_out, timed_out = await read_until_prompt(process.stdout, timeout_seconds=timeout_seconds)
                elapsed_ms = (time.perf_counter() - start) * 1000.0

                cleaned = clean_command_output(raw_out, cmd)
                # Validate captured response against authoritative shadow state
                val = StateValidator.validate(
                    command=cmd,
                    generated_output=cleaned,
                    rule_output=rule_output,
                    rule_code=rule_code,
                    username=username,
                    fs=shadow_fs,
                )

                val_checked = configuration == "llm_with_validation"
                val_passed: Optional[bool] = val.valid if val_checked else None
                fallback_triggered = bool(timed_out and configuration == "llm_with_validation")

                measurements.append(
                    CommandMeasurement(
                        command=cmd,
                        output=cleaned,
                        latency_ms=round(elapsed_ms, 2),
                        timed_out=timed_out,
                        contradiction_detected=bool(val.contradiction_detected or timed_out),
                        validation_checked=val_checked,
                        validation_passed=val_passed,
                        fallback_triggered=fallback_triggered,
                        working_directory=shadow_fs.cwd,
                        expected_outcome=rule_output,
                    )
                )

            try:
                process.stdin.write("exit\n")
                process.close()
            except Exception:
                pass
    except Exception as exc:
        conn_error = str(exc)

    return measurements, conn_error


def login_admin(client: httpx.Client, email: str, password: str) -> str:
    resp = client.post("/auth/login", json={"email": email, "password": password})
    resp.raise_for_status()
    data = resp.json()
    token = data.get("token")
    if not token:
        raise RuntimeError("Login succeeded but no JWT token was returned")
    return token


def create_evaluation_run(
    client: httpx.Client,
    token: str,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    resp = client.post(
        "/evaluations",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    resp.raise_for_status()
    data = resp.json()
    return data.get("run") or data


def update_evaluation_run(
    client: httpx.Client,
    token: str,
    run_id: str,
    payload: Dict[str, Any],
) -> Dict[str, Any]:
    resp = client.patch(
        f"/evaluations/{run_id}",
        json=payload,
        headers={"Authorization": f"Bearer {token}"},
    )
    resp.raise_for_status()
    data = resp.json()
    return data.get("run") or data


def ingest_evaluation_session(
    client: httpx.Client,
    internal_secret: str,
    decoy_id: str,
    evaluation_run_object_id: str,
    configuration: str,
    scenario: Dict[str, Any],
    measurements: List[CommandMeasurement],
    model_name: Optional[str],
    model_revision: Optional[str],
) -> None:
    session_id = f"eval-{configuration}-{scenario['id']}-{uuid.uuid4().hex[:8]}"
    responder_mode = (
        configuration
        if configuration in ("rule_based", "llm_no_validation", "llm_with_validation")
        else "rule_based"
    )
    headers = {
        "x-internal-token": internal_secret,
        "x-decoy-id": decoy_id,
    }

    create_resp = client.post(
        "/internal/sessions",
        headers=headers,
        json={
            "sessionId": session_id,
            "decoyId": decoy_id,
            "serviceType": "ssh",
            "sourceIp": "127.0.0.1",
            "sourceKind": "evaluation",
            "evaluationRunId": evaluation_run_object_id,
            "responderModeUsed": responder_mode,
            "startedAt": utc_now_iso(),
            "metadata": {
                "configuration": configuration,
                "scenarioId": scenario["id"],
                "scenarioName": scenario.get("name", scenario["id"]),
            },
        },
    )
    create_resp.raise_for_status()

    for idx, item in enumerate(measurements, start=1):
        event_id = f"{session_id}-ev-{idx}"
        val_status = (
            "not_applicable"
            if not item.validation_checked
            else ("passed" if item.validation_passed else "failed")
        )
        ev_resp = client.post(
            f"/internal/sessions/{session_id}/events",
            headers=headers,
            json={
                "eventId": event_id,
                "sequenceNumber": idx,
                "serviceType": "ssh",
                "sourceIp": "127.0.0.1",
                "timestamp": utc_now_iso(),
                "sourceKind": "evaluation",
                "evaluationRunId": evaluation_run_object_id,
                "responderMode": responder_mode,
                "modelName": model_name if configuration.startswith("llm_") else None,
                "modelRevision": model_revision if configuration.startswith("llm_") else None,
                "generatedResponse": item.output,
                "expectedOutcome": item.expected_outcome,
                "finalResponse": item.output,
                "latencyMs": item.latency_ms,
                "validation": {
                    "checked": item.validation_checked,
                    "valid": item.validation_passed,
                    "status": val_status,
                    "failureReason": "State contradiction or timeout detected"
                    if item.contradiction_detected and item.validation_checked
                    else None,
                    "contradictionDetected": item.contradiction_detected,
                },
                "fallback": {
                    "triggered": item.fallback_triggered,
                    "reason": "Inference timeout" if item.fallback_triggered else None,
                    "fallbackMode": "rule_based" if item.fallback_triggered else None,
                },
                "ssh": {
                    "command": item.command,
                    "workingDirectory": item.working_directory,
                    "exitCode": 124 if item.timed_out else 0,
                    "terminalOutput": item.output,
                },
            },
        )
        ev_resp.raise_for_status()

    close_resp = client.post(
        f"/internal/sessions/{session_id}/close",
        headers=headers,
        json={"status": "COMPLETED", "endedAt": utc_now_iso()},
    )
    close_resp.raise_for_status()


def aggregate_configuration_metrics(
    configuration: str,
    scenario_runs: List[List[CommandMeasurement]],
) -> Dict[str, Any]:
    all_measurements = [m for run in scenario_runs for m in run]
    latencies = [m.latency_ms for m in all_measurements]
    total_cmds = len(all_measurements)
    session_count = len(scenario_runs)

    contradictions = sum(1 for m in all_measurements if m.contradiction_detected)
    timeouts = sum(1 for m in all_measurements if m.timed_out)
    fallbacks = sum(1 for m in all_measurements if m.fallback_triggered)
    checked = [m for m in all_measurements if m.validation_checked]
    passed = sum(1 for m in checked if m.validation_passed)

    return {
        "configuration": configuration,
        "serviceType": "ssh",
        "sampleCount": total_cmds,
        "metrics": {
            "replyRealismScore": None,
            "contradictionsPerSession": round(contradictions / session_count, 3)
            if session_count > 0
            else 0.0,
            "medianLatencyMs": round(statistics.median(latencies), 2) if latencies else 0.0,
            "p95LatencyMs": round(compute_percentile(latencies, 95.0), 2) if latencies else 0.0,
            "timeoutRate": round((timeouts / total_cmds) * 100.0, 2) if total_cmds > 0 else 0.0,
            "fallbackRate": round((fallbacks / total_cmds) * 100.0, 2) if total_cmds > 0 else 0.0,
            "validationPassRate": round((passed / len(checked)) * 100.0, 2) if checked else None,
        },
        "evaluatedAt": utc_now_iso(),
    }


async def execute_evaluation(args: argparse.Namespace) -> int:
    scenarios_path = Path(args.scenarios).resolve()
    dataset = json.loads(scenarios_path.read_text(encoding="utf-8"))
    scenarios = dataset.get("scenarios", [])
    if not scenarios:
        raise RuntimeError(f"No scenarios found in {scenarios_path}")

    targets = [t.strip() for t in args.targets.split(",") if t.strip()]
    total_cases = sum(len(s.get("commands", [])) for s in scenarios) * len(targets)

    reproducibility = {
        "modelId": args.model_id,
        "modelRevision": args.model_revision,
        "quantization": args.quantization,
        "temperature": args.temperature,
        "maxNewTokens": args.max_new_tokens,
        "timeoutSeconds": args.command_timeout,
        "cowrieVersion": args.cowrie_version,
    }

    with httpx.Client(base_url=args.backend_url.rstrip("/"), timeout=30.0) as client:
        token = login_admin(client, args.admin_email, args.admin_password)
        run_doc = create_evaluation_run(
            client,
            token,
            {
                "name": args.run_name,
                "description": dataset.get("description", ""),
                "datasetName": dataset.get("datasetName", "ssh-eval-benchmark"),
                "datasetVersion": dataset.get("datasetVersion", "1.0"),
                "configurationsCompared": targets,
                "totalTestCases": total_cases,
                "reproducibility": reproducibility,
                "notes": f"Automated benchmark run across targets: {', '.join(targets)}",
            },
        )
        run_id = run_doc["runId"]
        run_object_id = run_doc["_id"]

        update_evaluation_run(client, token, run_id, {"status": "running"})

        results: List[Dict[str, Any]] = []
        skipped_notes: List[str] = []

        for config in targets:
            host = args.cowrie_host if config == "cowrie_baseline" else args.ssh_host
            port = args.cowrie_port if config == "cowrie_baseline" else args.ssh_port
            username = args.cowrie_username if config == "cowrie_baseline" else args.ssh_username
            password = args.cowrie_password if config == "cowrie_baseline" else args.ssh_password

            scenario_measurements: List[List[CommandMeasurement]] = []
            target_failed = False

            for scenario in scenarios:
                scen_user = scenario.get("username", username)
                measurements, err = await run_ssh_scenario(
                    host=host,
                    port=port,
                    username=scen_user,
                    password=password,
                    scenario=scenario,
                    configuration=config,
                    timeout_seconds=args.command_timeout,
                )
                if err:
                    msg = f"{config} ({host}:{port}) unreachable/failed on {scenario['id']}: {err}"
                    if args.skip_unavailable:
                        skipped_notes.append(msg)
                        target_failed = True
                        break
                    update_evaluation_run(
                        client,
                        token,
                        run_id,
                        {"status": "failed", "notes": msg},
                    )
                    raise RuntimeError(msg)

                scenario_measurements.append(measurements)
                ingest_evaluation_session(
                    client=client,
                    internal_secret=args.internal_secret,
                    decoy_id=args.decoy_id,
                    evaluation_run_object_id=run_object_id,
                    configuration=config,
                    scenario=scenario,
                    measurements=measurements,
                    model_name=args.model_id,
                    model_revision=args.model_revision,
                )

            if not target_failed and scenario_measurements:
                results.append(aggregate_configuration_metrics(config, scenario_measurements))

        final_notes = f"Completed targets: {', '.join(r['configuration'] for r in results)}"
        if skipped_notes:
            final_notes += " | Skipped: " + "; ".join(skipped_notes)

        final_run = update_evaluation_run(
            client,
            token,
            run_id,
            {
                "status": "completed" if results else "failed",
                "results": results,
                "reproducibility": reproducibility,
                "notes": final_notes,
            },
        )
        print(json.dumps({"runId": final_run["runId"], "status": final_run["status"], "results": results}, indent=2))
        return 0 if results else 1


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Adaptive Honeypot Research Evaluation Runner")
    parser.add_argument(
        "--scenarios",
        default=str(HONEYPOT_ROOT / "evaluation" / "scenarios" / "ssh_eval_v1.json"),
    )
    parser.add_argument("--backend-url", default=os.getenv("BACKEND_API_URL", "http://127.0.0.1:5000/api"))
    parser.add_argument("--admin-email", default=os.getenv("EVAL_ADMIN_EMAIL", "admin@test.com"))
    parser.add_argument("--admin-password", default=os.getenv("EVAL_ADMIN_PASSWORD", "Admin@123"))
    parser.add_argument("--internal-secret", default=os.getenv("INTERNAL_INGESTION_SECRET", ""))
    parser.add_argument("--decoy-id", default=os.getenv("EVAL_DECOY_ID", "ssh-eval-decoy"))
    parser.add_argument("--ssh-host", default=os.getenv("EVAL_SSH_HOST", "127.0.0.1"))
    parser.add_argument("--ssh-port", type=int, default=int(os.getenv("EVAL_SSH_PORT", "2222")))
    parser.add_argument("--ssh-username", default=os.getenv("EVAL_SSH_USERNAME", "root"))
    parser.add_argument("--ssh-password", default=os.getenv("EVAL_SSH_PASSWORD", "toor"))
    parser.add_argument("--cowrie-host", default=os.getenv("EVAL_COWRIE_HOST", "127.0.0.1"))
    parser.add_argument("--cowrie-port", type=int, default=int(os.getenv("EVAL_COWRIE_PORT", "2223")))
    parser.add_argument("--cowrie-username", default=os.getenv("EVAL_COWRIE_USERNAME", "root"))
    parser.add_argument("--cowrie-password", default=os.getenv("EVAL_COWRIE_PASSWORD", "toor"))
    parser.add_argument("--targets", default="rule_based")
    parser.add_argument("--skip-unavailable", action="store_true")
    parser.add_argument("--run-name", default="SSH Comparative Evaluation")
    parser.add_argument("--command-timeout", type=float, default=15.0)
    parser.add_argument("--model-id", default=os.getenv("LLM_MODEL_ID", "Qwen/Qwen2.5-Coder-7B-Instruct"))
    parser.add_argument("--model-revision", default=os.getenv("LLM_MODEL_REVISION", "main"))
    parser.add_argument("--quantization", default=os.getenv("LLM_QUANTIZATION", "4bit-nf4"))
    parser.add_argument("--temperature", type=float, default=0.2)
    parser.add_argument("--max-new-tokens", type=int, default=256)
    parser.add_argument("--cowrie-version", default="cowrie/cowrie:2.6.0")
    return parser.parse_args()


if __name__ == "__main__":
    raise SystemExit(asyncio.run(execute_evaluation(parse_args())))
