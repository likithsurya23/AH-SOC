"""Add SOC registration, heartbeat, and sync tracking fields to server_config

Revision ID: 0005_soc_integration_state
Revises: 0004_decoy_instance_tokens
Create Date: 2026-12-20 18:45:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005_soc_integration_state"
down_revision: Union[str, Sequence[str], None] = "0004_decoy_instance_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("server_config") as batch_op:
        batch_op.add_column(sa.Column("registered_with_soc", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("soc_registration_id", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("last_registered_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_heartbeat_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_heartbeat_status", sa.String(length=32), nullable=True))
        batch_op.add_column(sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_sync_error", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("total_synced_items", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("total_failed_deliveries", sa.Integer(), nullable=False, server_default="0"))


def downgrade() -> None:
    with op.batch_alter_table("server_config") as batch_op:
        batch_op.drop_column("total_failed_deliveries")
        batch_op.drop_column("total_synced_items")
        batch_op.drop_column("last_sync_error")
        batch_op.drop_column("last_sync_at")
        batch_op.drop_column("last_heartbeat_status")
        batch_op.drop_column("last_heartbeat_at")
        batch_op.drop_column("last_registered_at")
        batch_op.drop_column("soc_registration_id")
        batch_op.drop_column("registered_with_soc")
