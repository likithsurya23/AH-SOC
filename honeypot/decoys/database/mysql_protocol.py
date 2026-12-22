import asyncio
import struct
from typing import List, Tuple


def _lenenc_int(n: int) -> bytes:
    if n < 251:
        return bytes([n])
    if n < 2**16:
        return b"\xfc" + struct.pack("<H", n)
    if n < 2**24:
        return b"\xfd" + struct.pack("<I", n)[:3]
    return b"\xfe" + struct.pack("<Q", n)


def _lenenc_str(s: str) -> bytes:
    b = s.encode("utf-8", errors="replace")
    return _lenenc_int(len(b)) + b


def frame_packet(payload: bytes, seq_id: int) -> bytes:
    length = len(payload)
    header = struct.pack("<I", length)[:3] + bytes([seq_id & 0xFF])
    return header + payload


async def read_packet(reader: asyncio.StreamReader) -> Tuple[int, bytes]:
    header = await reader.readexactly(4)
    length = struct.unpack("<I", header[:3] + b"\x00")[0]
    seq_id = header[3]
    payload = await reader.readexactly(length) if length > 0 else b""
    return seq_id, payload


def build_handshake_v10(conn_id: int) -> bytes:
    protocol_version = b"\x0a"
    server_version = b"8.0.36-0ubuntu0.22.04.1\x00"
    thread_id = struct.pack("<I", conn_id)
    auth_plugin_data_1 = b"12345678"
    filler = b"\x00"
    cap_low = struct.pack("<H", 0xF7FF)
    charset = b"\x21"  # utf8_general_ci
    status_flags = struct.pack("<H", 0x0002)
    cap_high = struct.pack("<H", 0x81FF)
    auth_len = b"\x15"
    reserved = b"\x00" * 10
    auth_plugin_data_2 = b"901234567890\x00"
    plugin_name = b"mysql_native_password\x00"

    payload = (
        protocol_version
        + server_version
        + thread_id
        + auth_plugin_data_1
        + filler
        + cap_low
        + charset
        + status_flags
        + cap_high
        + auth_len
        + reserved
        + auth_plugin_data_2
        + plugin_name
    )
    return frame_packet(payload, 0)


def build_ok_packet(seq_id: int, affected_rows: int = 0) -> bytes:
    payload = (
        b"\x00"
        + _lenenc_int(affected_rows)
        + _lenenc_int(0)
        + struct.pack("<HH", 0x0002, 0)
    )
    return frame_packet(payload, seq_id)


def build_err_packet(seq_id: int, code: int, message: str) -> bytes:
    msg_bytes = message.encode("utf-8", errors="replace")[:512]
    payload = b"\xff" + struct.pack("<H", code) + b"#42000" + msg_bytes
    return frame_packet(payload, seq_id)


def build_eof_packet(seq_id: int) -> bytes:
    payload = b"\xfe\x00\x00\x02\x00"
    return frame_packet(payload, seq_id)


def build_resultset_packets(
    start_seq: int, columns: List[str], rows: List[List[str]]
) -> bytes:
    chunks = [frame_packet(_lenenc_int(len(columns)), start_seq)]
    seq = start_seq + 1

    for col in columns:
        col_def = (
            _lenenc_str("def")
            + _lenenc_str("")
            + _lenenc_str("")
            + _lenenc_str("")
            + _lenenc_str(col)
            + _lenenc_str(col)
            + b"\x0c"
            + struct.pack("<HI", 33, 255)
            + b"\xfd"  # MYSQL_TYPE_VAR_STRING
            + struct.pack("<HB", 0, 0)
            + b"\x00\x00"
        )
        chunks.append(frame_packet(col_def, seq))
        seq += 1

    chunks.append(build_eof_packet(seq))
    seq += 1

    for row in rows:
        row_payload = b"".join(_lenenc_str(str(val)) for val in row)
        chunks.append(frame_packet(row_payload, seq))
        seq += 1

    chunks.append(build_eof_packet(seq))
    return b"".join(chunks)
