import asyncio
import logging
import os
import signal
import time
import uuid
from datetime import datetime, timezone
from typing import Optional
import asyncssh

from config import HoneypotConfig, load_config
from ingestion_client import IngestionClient
from llm_engine import HuggingFaceLLMEngine
from responder import CommandResult, RuleBasedResponder

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("ssh-honeypot")


class HoneypotMetrics:
    def __init__(self) -> None:
        self.started_at = time.monotonic()
        self.active_sessions = 0
        self.total_interactions = 0


class HoneypotSSHSession(asyncssh.SSHServerSession):
    def __init__(
        self,
        conn: asyncssh.SSHServerConnection,
        config: HoneypotConfig,
        ingestion: IngestionClient,
        metrics: HoneypotMetrics,
        llm_engine: Optional[HuggingFaceLLMEngine] = None,
    ) -> None:
        self._conn = conn
        self._config = config
        self._ingestion = ingestion
        self._metrics = metrics

        peer = conn.get_extra_info("peername") or ("0.0.0.0", 0)
        self._source_ip = str(peer[0])
        self._source_port = int(peer[1]) if len(peer) > 1 and peer[1] else None
        self._username = str(conn.get_extra_info("username") or "root")

        self._session_id = f"ssh-{uuid.uuid4().hex[:12]}"
        self._responder = RuleBasedResponder(
            username=self._username,
            config=config,
            llm_engine=llm_engine,
        )
        self._chan: Optional[asyncssh.SSHServerChannel] = None
        self._buffer = ""
        self._sequence = 0
        self._closed = False
        self._pty_requested = False
        self._cmd_lock = asyncio.Lock()
        self._session_created_task: Optional[asyncio.Task] = None

    def connection_made(self, chan: asyncssh.SSHServerChannel) -> None:
        self._chan = chan
        self._metrics.active_sessions += 1
        started_at = datetime.now(timezone.utc).isoformat()
        logger.info(
            "Session started: id=%s ip=%s user=%s",
            self._session_id,
            self._source_ip,
            self._username,
        )
        self._session_created_task = asyncio.create_task(
            self._ingestion.create_session(
                session_id=self._session_id,
                source_ip=self._source_ip,
                source_port=self._source_port,
                username=self._username,
                started_at=started_at,
            )
        )

    def pty_requested(self, term_type, term_size, term_modes) -> bool:
        self._pty_requested = True
        return True

    def shell_requested(self) -> bool:
        return True

    def exec_requested(self, command: str) -> bool:
        asyncio.create_task(self._handle_exec(command))
        return True

    def session_started(self) -> None:
        if self._chan and self._pty_requested:
            self._chan.write(
                "Welcome to Ubuntu 22.04.4 LTS (GNU/Linux 5.15.0-105-generic x86_64)\r\n\r\n"
            )
            self._chan.write(self._responder.prompt())

    async def _ensure_session_created(self) -> None:
        if self._session_created_task is not None:
            await self._session_created_task
            self._session_created_task = None

    async def _process_command(self, raw_cmd: str) -> bool:
        await self._ensure_session_created()
        cleaned = raw_cmd.strip()
        result: Optional[CommandResult] = None

        if (
            cleaned
            and self._config.use_shared_ai_service
            and self._config.responder_mode in ("llm_no_validation", "llm_with_validation")
        ):
            ai_data = await self._ingestion.request_ai_response(
                session_id=self._session_id,
                username=self._username,
                command=cleaned,
                responder_mode=self._config.responder_mode,
            )
            if ai_data is not None:
                self._responder.fs.cwd = ai_data.get("working_directory", self._responder.fs.cwd)
                should_exit = cleaned.split()[0] in ("exit", "logout")
                output_text = str(ai_data.get("output", ""))
                result = CommandResult(
                    command=cleaned,
                    output=output_text,
                    exit_code=int(ai_data.get("exit_code", 0)),
                    working_directory=self._responder.fs.cwd,
                    latency_ms=float(ai_data.get("latency_ms", 0.0)),
                    responder_mode=str(ai_data.get("responder_mode", self._config.responder_mode)),
                    generated_response=output_text,
                    expected_outcome=output_text,
                    final_response=output_text,
                    model_name=ai_data.get("model_name"),
                    model_revision=ai_data.get("model_revision"),
                    validation_checked=bool(ai_data.get("validation_checked", False)),
                    validation_valid=ai_data.get("validation_valid"),
                    validation_status=str(ai_data.get("validation_status", "not_applicable")),
                    validation_failure_reason=ai_data.get("validation_failure_reason"),
                    contradiction_detected=bool(ai_data.get("contradiction_detected", False)),
                    fallback_triggered=bool(ai_data.get("fallback_triggered", False)),
                    fallback_reason=ai_data.get("fallback_reason"),
                    fallback_mode=ai_data.get("fallback_mode"),
                    should_exit=should_exit,
                )

        if result is None:
            result = await self._responder.handle_command_async(raw_cmd)

        if result.command:
            self._sequence += 1
            self._metrics.total_interactions += 1
            event_id = f"{self._session_id}-evt-{self._sequence}"
            timestamp = datetime.now(timezone.utc).isoformat()

            await self._ingestion.ingest_event(
                session_id=self._session_id,
                event_id=event_id,
                sequence_number=self._sequence,
                source_ip=self._source_ip,
                timestamp=timestamp,
                command=result.command,
                working_directory=result.working_directory,
                exit_code=result.exit_code,
                terminal_output=result.output,
                latency_ms=result.latency_ms,
                responder_mode=result.responder_mode,
                generated_response=result.generated_response,
                expected_outcome=result.expected_outcome,
                final_response=result.final_response,
                model_name=result.model_name,
                model_revision=result.model_revision,
                validation_checked=result.validation_checked,
                validation_valid=result.validation_valid,
                validation_status=result.validation_status,
                validation_failure_reason=result.validation_failure_reason,
                contradiction_detected=result.contradiction_detected,
                fallback_triggered=result.fallback_triggered,
                fallback_reason=result.fallback_reason,
                fallback_mode=result.fallback_mode,
            )

        if self._chan and result.output:
            self._chan.write(result.output.replace("\n", "\r\n"))

        if result.should_exit:
            await self._close_session("COMPLETED")
            if self._chan:
                self._chan.exit(0)
            return True

        return False

    async def _handle_exec(self, command: str) -> None:
        try:
            await self._process_command(command)
            await self._close_session("COMPLETED")
            if self._chan:
                self._chan.exit(0)
        except Exception as exc:
            logger.error("Exec error on %s: %s", self._session_id, exc)
            await self._close_session("INTERRUPTED")

    def data_received(self, data: str, datatype: asyncssh.DataType) -> None:
        if not self._chan or self._closed:
            return

        self._buffer += data
        if "\n" in self._buffer or "\r" in self._buffer:
            normalized = self._buffer.replace("\r\n", "\n").replace("\r", "\n")
            lines = normalized.split("\n")
            self._buffer = lines.pop()
            if lines:
                asyncio.create_task(self._run_lines(lines))

    async def _run_lines(self, lines) -> None:
        async with self._cmd_lock:
            for line in lines:
                if self._closed:
                    return
                if len(line) > self._config.max_line_length:
                    line = line[: self._config.max_line_length]
                if self._sequence >= self._config.max_session_events:
                    if self._chan:
                        self._chan.write("Session interaction limit reached.\r\n")
                        self._chan.exit(0)
                    await self._close_session("COMPLETED")
                    return
                exited = await self._process_command(line)
                if exited:
                    return
                if self._chan and self._pty_requested and not self._closed:
                    self._chan.write(self._responder.prompt())

    def eof_received(self) -> bool:
        return False

    def connection_lost(self, exc: Optional[Exception]) -> None:
        if not self._closed:
            asyncio.create_task(self._close_session("INTERRUPTED"))

    async def _close_session(self, status: str) -> None:
        if self._closed:
            return
        self._closed = True
        self._metrics.active_sessions = max(0, self._metrics.active_sessions - 1)
        await self._ensure_session_created()
        ended_at = datetime.now(timezone.utc).isoformat()
        await self._ingestion.close_session(self._session_id, status, ended_at)
        logger.info("Session closed: id=%s status=%s events=%d", self._session_id, status, self._sequence)


class HoneypotSSHServer(asyncssh.SSHServer):
    def __init__(
        self,
        config: HoneypotConfig,
        ingestion: IngestionClient,
        metrics: HoneypotMetrics,
        llm_engine: Optional[HuggingFaceLLMEngine] = None,
    ) -> None:
        self._config = config
        self._ingestion = ingestion
        self._metrics = metrics
        self._llm_engine = llm_engine
        self._conn: Optional[asyncssh.SSHServerConnection] = None

    def connection_made(self, conn: asyncssh.SSHServerConnection) -> None:
        self._conn = conn

    def password_auth_supported(self) -> bool:
        return True

    def validate_password(self, username: str, password: str) -> bool:
        # Never authenticate against host OS; accept credentials into isolated synthetic session
        return True

    def session_requested(self) -> asyncssh.SSHServerSession:
        assert self._conn is not None
        return HoneypotSSHSession(
            conn=self._conn,
            config=self._config,
            ingestion=self._ingestion,
            metrics=self._metrics,
            llm_engine=self._llm_engine,
        )


def ensure_host_key(key_path: str) -> str:
    if os.path.exists(key_path):
        return key_path
    os.makedirs(os.path.dirname(key_path) or ".", exist_ok=True)
    key = asyncssh.generate_private_key("ssh-ed25519")
    key.write_private_key(key_path)
    return key_path


async def heartbeat_loop(
    config: HoneypotConfig,
    ingestion: IngestionClient,
    metrics: HoneypotMetrics,
    stop_event: asyncio.Event,
) -> None:
    while not stop_event.is_set():
        uptime = int(time.monotonic() - metrics.started_at)
        await ingestion.send_heartbeat(
            status="online",
            uptime_seconds=uptime,
            active_sessions_count=metrics.active_sessions,
            total_interactions_count=metrics.total_interactions,
        )
        try:
            await asyncio.wait_for(
                stop_event.wait(), timeout=config.heartbeat_interval_seconds
            )
        except asyncio.TimeoutError:
            continue


async def run_honeypot(config: Optional[HoneypotConfig] = None) -> None:
    cfg = config or load_config()
    if not cfg.internal_ingestion_secret:
        raise RuntimeError("INTERNAL_INGESTION_SECRET must be set")

    host_key = ensure_host_key(cfg.host_key_path)
    ingestion = IngestionClient(cfg)
    metrics = HoneypotMetrics()
    stop_event = asyncio.Event()

    llm_engine = None
    if (
        not cfg.use_shared_ai_service
        and cfg.responder_mode in ("llm_no_validation", "llm_with_validation")
    ):
        llm_engine = HuggingFaceLLMEngine(cfg)
        llm_engine.load_once()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    server = await asyncssh.create_server(
        lambda: HoneypotSSHServer(cfg, ingestion, metrics, llm_engine),
        cfg.bind_host,
        cfg.bind_port,
        server_host_keys=[host_key],
    )
    logger.info(
        "SSH Honeypot listening on %s:%d (decoyId=%s)",
        cfg.bind_host,
        cfg.bind_port,
        cfg.decoy_id,
    )

    hb_task = asyncio.create_task(heartbeat_loop(cfg, ingestion, metrics, stop_event))
    try:
        await stop_event.wait()
    finally:
        stop_event.set()
        hb_task.cancel()
        await ingestion.send_heartbeat(
            status="offline",
            uptime_seconds=0,
            active_sessions_count=0,
            total_interactions_count=metrics.total_interactions,
        )
        server.close()
        await server.wait_closed()
        await ingestion.close()


if __name__ == "__main__":
    asyncio.run(run_honeypot())
