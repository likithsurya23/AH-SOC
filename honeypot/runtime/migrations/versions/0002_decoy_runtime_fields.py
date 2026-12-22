"""Add Docker runtime lifecycle fields to decoys table

Revision ID: 0002_decoy_runtime_fields
Revises: 0001_initial_foundation
Create Date: 2026-12-20 18:15:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_decoy_runtime_fields"
down_revision: Union[str, Sequence[str], None] = "0001_initial_foundation"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("decoys") as batch_op:
        batch_op.add_column(sa.Column("container_name", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("container_id", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("image", sa.String(length=256), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("container_port", sa.Integer(), nullable=False, server_default="2222"))
        batch_op.add_column(sa.Column("cpu_limit_millicores", sa.Integer(), nullable=False, server_default="500"))
        batch_op.add_column(sa.Column("memory_limit_mb", sa.Integer(), nullable=False, server_default="256"))
        batch_op.add_column(sa.Column("network_mode", sa.String(length=64), nullable=False, server_default="isolated"))
        batch_op.add_column(sa.Column("auto_start", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("last_reconciled_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_error", sa.Text(), nullable=True))
        batch_op.create_index("ix_decoys_container_name", ["container_name"], unique=True)
        batch_op.create_index("ix_decoys_container_id", ["container_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("decoys") as batch_op:
        batch_op.drop_index("ix_decoys_container_id")
        batch_op.drop_index("ix_decoys_container_name")
        batch_op.drop_column("last_error")
        batch_op.drop_column("last_reconciled_at")
        batch_op.drop_column("auto_start")
        batch_op.drop_column("network_mode")
        batch_op.drop_column("memory_limit_mb")
        batch_op.drop_column("cpu_limit_millicores")
        batch_op.drop_column("container_port")
        batch_op.drop_column("image")
        batch_op.drop_column("container_id")
        batch_op.drop_column("container_name")
