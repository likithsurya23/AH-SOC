from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.models import SyncQueueItem
from app.infrastructure.soc_sync import SocSyncClient
from app.modules.integration.schemas import SocConnectivityData
from app.modules.runtime.service import get_or_create_server_identity


async def get_soc_connectivity_status(
    db: Session,
    settings: Settings,
) -> SocConnectivityData:
    """Return SOC connectivity status, registration info, and outbox sync metrics."""
    identity = get_or_create_server_identity(db, settings)
    client = SocSyncClient(settings)
    connectivity, detail = await client.probe_connectivity()
    pending_count = (
        db.scalar(
            select(func.count())
            .select_from(SyncQueueItem)
            .where(SyncQueueItem.status == "pending")
        )
        or 0
    )

    return SocConnectivityData(
        independent_mode=True,
        sync_enabled=settings.soc_sync_enabled,
        configured=client.is_configured(),
        auth_configured=bool(settings.soc_api_key),
        hmac_signing_enabled=bool(settings.soc_shared_secret),
        connectivity=connectivity,
        detail=detail,
        registered_with_soc=identity.registered_with_soc,
        soc_registration_id=identity.soc_registration_id,
        last_registered_at=identity.last_registered_at,
        last_heartbeat_at=identity.last_heartbeat_at,
        last_heartbeat_status=identity.last_heartbeat_status,
        last_sync_at=identity.last_sync_at,
        last_sync_error=identity.last_sync_error,
        pending_sync_items=pending_count,
        total_synced_items=identity.total_synced_items,
        total_failed_deliveries=identity.total_failed_deliveries,
    )
