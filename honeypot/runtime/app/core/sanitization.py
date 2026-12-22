"""Untrusted input sanitization, sensitive-data redaction, and size-limit enforcement."""

import json
import re
from typing import Any, Dict

SENSITIVE_HEADER_KEYS = {
    "authorization",
    "cookie",
    "set-cookie",
    "x-api-key",
    "x-internal-token",
    "x-soc-api-key",
    "x-soc-signature",
    "x-decoy-heartbeat-token",
    "proxy-authorization",
}

REDACTION_PATTERNS = [
    (re.compile(r"(?i)(bearer\s+)[a-z0-9\-._~+/]+=*"), r"\1[REDACTED]"),
    (re.compile(r"(?i)(password|passwd|pwd|secret|api_key|token)\s*([=:])\s*['\"]?[^\s'\",;&]+['\"]?"), r"\1\2[REDACTED]"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----"), "[REDACTED_PRIVATE_KEY]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
]


def sanitize_text(value: str, max_chars: int = 4096) -> str:
    """Strip unsafe control bytes, redact secrets, and enforce character limits."""
    cleaned = value.replace("\x00", "")
    for pattern, replacement in REDACTION_PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    if len(cleaned) > max_chars:
        return cleaned[:max_chars] + "...[TRUNCATED]"
    return cleaned


def sanitize_headers(headers: Dict[str, Any], max_chars: int = 1024) -> Dict[str, str]:
    """Redact sensitive HTTP headers and sanitize values."""
    result: Dict[str, str] = {}
    for key, val in headers.items():
        key_str = str(key)
        if key_str.lower() in SENSITIVE_HEADER_KEYS:
            result[key_str] = "[REDACTED]"
        else:
            result[key_str] = sanitize_text(str(val), max_chars=max_chars)
    return result


def sanitize_payload(obj: Any, max_chars: int = 4096) -> Any:
    """Recursively sanitize untrusted dictionaries/lists/strings."""
    if isinstance(obj, str):
        return sanitize_text(obj, max_chars=max_chars)
    if isinstance(obj, dict):
        sanitized: Dict[str, Any] = {}
        for k, v in obj.items():
            k_str = str(k)
            if k_str.lower() == "headers" and isinstance(v, dict):
                sanitized[k_str] = sanitize_headers(v, max_chars=min(max_chars, 1024))
            elif k_str.lower() in SENSITIVE_HEADER_KEYS:
                sanitized[k_str] = "[REDACTED]"
            else:
                sanitized[k_str] = sanitize_payload(v, max_chars=max_chars)
        return sanitized
    if isinstance(obj, list):
        return [sanitize_payload(item, max_chars=max_chars) for item in obj[:100]]
    return obj


def serialize_bounded_json(obj: Any, max_bytes: int = 16384, max_chars: int = 4096) -> str:
    """Sanitize and serialize payload JSON within a strict byte budget."""
    sanitized = sanitize_payload(obj, max_chars=max_chars)
    encoded = json.dumps(sanitized, default=str)
    if len(encoded.encode("utf-8")) <= max_bytes:
        return encoded
    truncated = json.dumps({"truncated": True, "preview": encoded[: max_bytes // 2]})
    return truncated
