import hashlib
import hmac
import logging
import secrets
import time
from typing import Optional

from fastapi import Depends, Header, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.exceptions import AppException
from app.db.models import Decoy
from app.db.session import get_db

audit_logger = logging.getLogger("ah_server.auth_audit")


def hash_token(raw_token: str) -> str:
    """Compute SHA-256 hex digest for storing instance-specific tokens safely."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_instance_token() -> str:
    """Generate a cryptographically random per-decoy ingestion token."""
    return f"ahd_{secrets.token_urlsafe(32)}"


def _matches_any(candidate: Optional[str], *valid_secrets: str) -> bool:
    if not candidate:
        return False
    for secret in valid_secrets:
        if secret and hmac.compare_digest(candidate, secret):
            return True
    return False


def verify_internal_token(
    request: Request,
    x_internal_token: Optional[str] = Header(default=None, alias="x-internal-token"),
    x_decoy_id: Optional[str] = Header(default=None, alias="x-decoy-id"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> str:
    """
    Verify decoy-to-server ingestion authentication.

    Checks instance-specific decoy token hash first (if `x-decoy-id` is registered
    with `ingestion_token_hash`), then falls back to `INTERNAL_INGESTION_SECRET`
    (and `INTERNAL_INGESTION_SECRET_PREVIOUS` during key rotation).
    """
    if not x_internal_token:
        audit_logger.warning(
            "AUTH_DENIED | scope=internal_ingestion | decoy_id=%s | path=%s | reason=missing_token",
            x_decoy_id or "unknown",
            request.url.path,
        )
        raise AppException(
            code="UNAUTHORIZED_INTERNAL_TOKEN",
            message="Invalid or missing internal authentication token",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if x_decoy_id:
        decoy = db.execute(select(Decoy).where(Decoy.decoy_id == x_decoy_id)).scalar_one_or_none()
        if decoy is not None and decoy.ingestion_token_hash:
            candidate_hash = hash_token(x_internal_token)
            if hmac.compare_digest(candidate_hash, decoy.ingestion_token_hash) or (
                decoy.previous_ingestion_token_hash
                and hmac.compare_digest(candidate_hash, decoy.previous_ingestion_token_hash)
            ):
                return x_internal_token

    if _matches_any(
        x_internal_token,
        settings.internal_ingestion_secret,
        settings.internal_ingestion_secret_previous,
    ):
        return x_internal_token

    if not settings.internal_ingestion_secret:
        raise AppException(
            code="INTERNAL_AUTH_NOT_CONFIGURED",
            message="Internal ingestion secret is not configured",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    audit_logger.warning(
        "AUTH_DENIED | scope=internal_ingestion | decoy_id=%s | path=%s | reason=invalid_token",
        x_decoy_id or "unknown",
        request.url.path,
    )
    raise AppException(
        code="UNAUTHORIZED_INTERNAL_TOKEN",
        message="Invalid or missing internal authentication token",
        status_code=status.HTTP_401_UNAUTHORIZED,
    )


def compute_hmac_signature(secret: str, timestamp: str, method: str, path: str, body: bytes) -> str:
    """Compute HMAC-SHA256 signature for service-to-service SOC requests."""
    payload = f"{timestamp}.{method.upper()}.{path}.".encode("utf-8") + body
    return hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()


async def _authenticate_service_request(
    request: Request,
    x_soc_api_key: Optional[str],
    x_soc_timestamp: Optional[str],
    x_soc_signature: Optional[str],
    settings: Settings,
    allow_readonly_console_key: bool,
) -> dict[str, str]:
    if not settings.soc_api_key and not (allow_readonly_console_key and settings.console_readonly_api_key):
        raise AppException(
            code="SOC_AUTH_NOT_CONFIGURED",
            message="SOC service authentication is not configured on this server",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    is_soc_admin = _matches_any(
        x_soc_api_key,
        settings.soc_api_key,
        settings.soc_api_key_previous,
    )
    is_console_readonly = allow_readonly_console_key and _matches_any(
        x_soc_api_key,
        settings.console_readonly_api_key,
    )

    if not is_soc_admin and not is_console_readonly:
        audit_logger.warning(
            "AUTH_DENIED | scope=soc_service | path=%s | reason=invalid_api_key",
            request.url.path,
        )
        raise AppException(
            code="UNAUTHORIZED_SOC_CLIENT",
            message="Invalid or missing SOC API key",
            status_code=status.HTTP_401_UNAUTHORIZED,
        )

    if is_soc_admin and settings.soc_shared_secret:
        if not x_soc_timestamp or not x_soc_signature:
            audit_logger.warning(
                "AUTH_DENIED | scope=soc_service | path=%s | reason=missing_hmac_signature",
                request.url.path,
            )
            raise AppException(
                code="MISSING_SOC_SIGNATURE",
                message="Signed SOC requests require x-soc-timestamp and x-soc-signature headers",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            ts_int = int(x_soc_timestamp)
        except ValueError as exc:
            raise AppException(
                code="INVALID_SOC_TIMESTAMP",
                message="x-soc-timestamp must be a Unix epoch integer",
                status_code=status.HTTP_401_UNAUTHORIZED,
            ) from exc

        if abs(int(time.time()) - ts_int) > settings.soc_signature_ttl_seconds:
            audit_logger.warning(
                "AUTH_DENIED | scope=soc_service | path=%s | reason=expired_hmac_signature",
                request.url.path,
            )
            raise AppException(
                code="EXPIRED_SOC_SIGNATURE",
                message="SOC request signature timestamp has expired",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

        body = await request.body()
        sig_valid = False
        for secret in (settings.soc_shared_secret, settings.soc_shared_secret_previous):
            if secret:
                expected_sig = compute_hmac_signature(
                    secret=secret,
                    timestamp=x_soc_timestamp,
                    method=request.method,
                    path=request.url.path,
                    body=body,
                )
                if hmac.compare_digest(x_soc_signature, expected_sig):
                    sig_valid = True
                    break

        if not sig_valid:
            audit_logger.warning(
                "AUTH_DENIED | scope=soc_service | path=%s | reason=invalid_hmac_signature",
                request.url.path,
            )
            raise AppException(
                code="INVALID_SOC_SIGNATURE",
                message="SOC request HMAC signature verification failed",
                status_code=status.HTTP_401_UNAUTHORIZED,
            )

    role = "soc_admin" if is_soc_admin else "console_readonly"
    auth_mode = (
        "hmac+api_key"
        if (is_soc_admin and settings.soc_shared_secret)
        else "api_key"
    )
    audit_logger.info(
        "AUTH_GRANTED | role=%s | mode=%s | method=%s | path=%s",
        role,
        auth_mode,
        request.method,
        request.url.path,
    )
    return {"auth_mode": auth_mode, "role": role}


async def verify_soc_service_auth(
    request: Request,
    x_soc_api_key: Optional[str] = Header(default=None, alias="x-soc-api-key"),
    x_soc_timestamp: Optional[str] = Header(default=None, alias="x-soc-timestamp"),
    x_soc_signature: Optional[str] = Header(default=None, alias="x-soc-signature"),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Verify full SOC service-to-service admin authentication (with key rotation & HMAC)."""
    return await _authenticate_service_request(
        request=request,
        x_soc_api_key=x_soc_api_key,
        x_soc_timestamp=x_soc_timestamp,
        x_soc_signature=x_soc_signature,
        settings=settings,
        allow_readonly_console_key=False,
    )


async def verify_console_or_soc_read(
    request: Request,
    x_soc_api_key: Optional[str] = Header(default=None, alias="x-soc-api-key"),
    x_soc_timestamp: Optional[str] = Header(default=None, alias="x-soc-timestamp"),
    x_soc_signature: Optional[str] = Header(default=None, alias="x-soc-signature"),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Verify read-only telemetry access for either the Next.js console or SOC backend."""
    if request.method.upper() not in ("GET", "HEAD", "OPTIONS", "POST"):
        raise AppException(
            code="READONLY_SCOPE_REQUIRED",
            message="Console key only permits read-only operations",
            status_code=status.HTTP_403_FORBIDDEN,
        )
    return await _authenticate_service_request(
        request=request,
        x_soc_api_key=x_soc_api_key,
        x_soc_timestamp=x_soc_timestamp,
        x_soc_signature=x_soc_signature,
        settings=settings,
        allow_readonly_console_key=True,
    )


def _get_ws_signing_secret(settings: Settings) -> str:
    return settings.ws_ticket_secret or settings.soc_shared_secret or settings.soc_api_key


def issue_ws_ticket(settings: Settings) -> tuple[str, int]:
    """Issue a short-lived HMAC-signed WebSocket ticket (never the raw API key)."""
    secret = _get_ws_signing_secret(settings)
    if not secret:
        raise AppException(
            code="WS_AUTH_NOT_CONFIGURED",
            message="WebSocket authentication secret is not configured",
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        )
    exp = int(time.time()) + settings.ws_ticket_ttl_seconds
    nonce = secrets.token_hex(8)
    payload = f"ws.{exp}.{nonce}"
    sig = hmac.new(secret.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}", settings.ws_ticket_ttl_seconds


def verify_ws_ticket(ticket: Optional[str], settings: Settings) -> bool:
    """Validate an ephemeral WebSocket ticket."""
    if not ticket or not isinstance(ticket, str):
        return False
    parts = ticket.split(".")
    if len(parts) != 4:
        return False
    prefix, exp_str, nonce, sig = parts
    if prefix != "ws":
        return False
    try:
        exp = int(exp_str)
    except ValueError:
        return False
    if exp < int(time.time()):
        return False

    secret = _get_ws_signing_secret(settings)
    if not secret:
        return False
    expected = hmac.new(
        secret.encode("utf-8"),
        f"{prefix}.{exp_str}.{nonce}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(sig, expected)
