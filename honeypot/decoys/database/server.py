import asyncio
import logging
import signal
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

from config import DbHoneypotConfig, load_config
from ingestion_client import DbIngestionClient
from mysql_protocol import (
    build_err_packet,
    build_handshake_v10,
    build_ok_packet,
    build_resultset_packets,
    read_packet,
)
from synthetic_db import SyntheticMySQLState

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("db-honeypot")

COM_QUIT = 0x01
COM_INIT_DB = 0x02
COM_QUERY = 0x03
COM_PING = 0x0E


class DbMetrics:
    def __init__(self) -> None:
        self.started_at = time.monotonic()
        self.active_sessions = 0
        self.total_interactions = 0
        self.conn_counter = 0


async def handle_mysql_client(
    reader: asyncio.StreamReader,
    writer: asyncio.StreamWriter,
    config: DbHoneypotConfig,
    ingestion: DbIngestionClient,
    metrics: DbMetrics,
) -> None:
    metrics.conn_counter += 1
    conn_id = metrics.conn_counter
    peer = writer.get_extra_info("peername") or ("0.0.0.0", 0)
    source_ip = str(peer[0])
    source_port = int(peer[1]) if len(peer) > 1 and peer[1] else None

    session_id = f"db-{uuid.uuid4().hex[:12]}"
    db_state = SyntheticMySQLState(default_db=config.default_db_name)
    sequence = 0
    close_status = "INTERRUPTED"
    session_created = False

    try:
        # 1. Send MySQL Handshake v10
        writer.write(build_handshake_v10(conn_id))
        await writer.drain()

        # 2. Read Client Handshake Response (never authenticate against real DB)
        _seq, _auth_payload = await asyncio.wait_for(read_packet(reader), timeout=10.0)
        writer.write(build_ok_packet(2))
        await writer.drain()

        metrics.active_sessions += 1
        session_created = await ingestion.create_session(
            session_id=session_id,
            source_ip=source_ip,
            source_port=source_port,
            started_at=datetime.now(timezone.utc).isoformat(),
        )
        logger.info("DB session started: id=%s ip=%s", session_id, source_ip)

        # 3. Command loop
        while True:
            try:
                _seq, payload = await asyncio.wait_for(read_packet(reader), timeout=120.0)
            except (asyncio.IncompleteReadError, asyncio.TimeoutError):
                break

            if not payload:
                continue

            cmd = payload[0]
            if cmd == COM_QUIT:
                close_status = "COMPLETED"
                break
            if cmd == COM_PING:
                writer.write(build_ok_packet(1))
                await writer.drain()
                continue

            if cmd == COM_INIT_DB:
                target_db = payload[1:].decode("utf-8", errors="replace").strip()
                raw_query = f"USE {target_db}"
            elif cmd == COM_QUERY:
                raw_query = payload[1 : 1 + config.max_query_length].decode(
                    "utf-8", errors="replace"
                )
            else:
                writer.write(build_err_packet(1, 1047, "Unknown command"))
                await writer.drain()
                continue

            outcome = db_state.execute(raw_query)

            if outcome.error_code is not None:
                writer.write(build_err_packet(1, outcome.error_code, outcome.error_message or "Error"))
            elif outcome.columns is not None and outcome.rows is not None:
                writer.write(build_resultset_packets(1, outcome.columns, outcome.rows))
            else:
                writer.write(build_ok_packet(1, outcome.affected_rows))
            await writer.drain()

            sequence += 1
            metrics.total_interactions += 1
            if session_created:
                await ingestion.ingest_event(
                    session_id=session_id,
                    event_id=f"{session_id}-evt-{sequence}",
                    sequence_number=sequence,
                    source_ip=source_ip,
                    timestamp=datetime.now(timezone.utc).isoformat(),
                    database_name=db_state.current_db,
                    query=outcome.query,
                    affected_rows=outcome.affected_rows,
                    simulated_result=outcome.summary_text,
                    latency_ms=outcome.latency_ms,
                )
    except Exception as exc:
        logger.warning("DB session %s error: %s", session_id, exc)
    finally:
        if session_created:
            metrics.active_sessions = max(0, metrics.active_sessions - 1)
            await ingestion.close_session(
                session_id=session_id,
                status=close_status,
                ended_at=datetime.now(timezone.utc).isoformat(),
            )
            logger.info("DB session closed: id=%s status=%s events=%d", session_id, close_status, sequence)
        try:
            writer.close()
            await writer.wait_closed()
        except Exception:
            pass


async def heartbeat_loop(
    config: DbHoneypotConfig,
    ingestion: DbIngestionClient,
    metrics: DbMetrics,
    stop_event: asyncio.Event,
) -> None:
    while not stop_event.is_set():
        uptime = int(time.monotonic() - metrics.started_at)
        await ingestion.send_heartbeat(
            status="online",
            uptime_seconds=uptime,
            active_sessions=metrics.active_sessions,
            total_interactions=metrics.total_interactions,
        )
        try:
            await asyncio.wait_for(
                stop_event.wait(), timeout=config.heartbeat_interval_seconds
            )
        except asyncio.TimeoutError:
            continue


async def run_db_honeypot() -> None:
    cfg = load_config()
    if not cfg.internal_ingestion_secret:
        raise RuntimeError("INTERNAL_INGESTION_SECRET must be set")

    ingestion = DbIngestionClient(cfg)
    metrics = DbMetrics()
    stop_event = asyncio.Event()

    server = await asyncio.start_server(
        lambda r, w: handle_mysql_client(r, w, cfg, ingestion, metrics),
        cfg.bind_host,
        cfg.bind_port,
    )
    logger.info(
        "MySQL Honeypot listening on %s:%d (decoyId=%s)",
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
        server.close()
        await server.wait_closed()
        await ingestion.close()


if __name__ == "__main__":
    asyncio.run(run_db_honeypot())
