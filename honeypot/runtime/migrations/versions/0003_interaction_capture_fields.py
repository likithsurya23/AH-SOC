"""Add session lifecycle and normalized event capture columns

Revision ID: 0003_interaction_capture_fields
Revises: 0002_decoy_runtime_fields
Create Date: 2026-12-20 18:20:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_interaction_capture_fields"
down_revision: Union[str, Sequence[str], None] = "0002_decoy_runtime_fields"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("sessions") as batch_op:
        batch_op.add_column(sa.Column("status", sa.String(length=32), nullable=False, server_default="active"))
        batch_op.add_column(sa.Column("event_count", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("last_activity_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index("ix_sessions_status", ["status"], unique=False)

    with op.batch_alter_table("events") as batch_op:
        batch_op.add_column(sa.Column("sequence_number", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("source_ip", sa.String(length=64), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("source_kind", sa.String(length=32), nullable=False, server_default="operational"))
        batch_op.add_column(sa.Column("responder_mode", sa.String(length=64), nullable=False, server_default="rule_based"))
        batch_op.add_column(sa.Column("model_name", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("model_revision", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("validation_checked", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("validation_valid", sa.Boolean(), nullable=True))
        batch_op.add_column(sa.Column("validation_status", sa.String(length=32), nullable=False, server_default="not_applicable"))
        batch_op.add_column(sa.Column("contradiction_detected", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("fallback_triggered", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("fallback_mode", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("response_text", sa.Text(), nullable=True))
        batch_op.create_index("ix_events_sequence_number", ["sequence_number"], unique=False)
        batch_op.create_index("ix_events_source_ip", ["source_ip"], unique=False)
        batch_op.create_index("ix_events_contradiction_detected", ["contradiction_detected"], unique=False)
        batch_op.create_index("ix_events_fallback_triggered", ["fallback_triggered"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("events") as batch_op:
        batch_op.drop_index("ix_events_fallback_triggered")
        batch_op.drop_index("ix_events_contradiction_detected")
        batch_op.drop_index("ix_events_source_ip")
        batch_op.drop_index("ix_events_sequence_number")
        batch_op.drop_column("response_text")
        batch_op.drop_column("fallback_mode")
        batch_op.drop_column("fallback_triggered")
        batch_op.drop_column("contradiction_detected")
        batch_op.drop_column("validation_status")
        batch_op.drop_column("validation_valid")
        batch_op.drop_column("validation_checked")
        batch_op.drop_column("model_revision")
        batch_op.drop_column("model_name")
        batch_op.drop_column("responder_mode")
        batch_op.drop_column("source_kind")
        batch_op.drop_column("source_ip")
        batch_op.drop_column("sequence_number")

    with op.batch_alter_table("sessions") as batch_op:
        batch_op.drop_index("ix_sessions_status")
        batch_op.drop_column("last_activity_at")
        batch_op.drop_column("event_count")
        batch_op.drop_column("status")
