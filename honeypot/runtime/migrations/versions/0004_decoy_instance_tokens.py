from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004_decoy_instance_tokens"
down_revision: Union[str, Sequence[str], None] = "0003_interaction_capture_fields"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("decoys") as batch_op:
        batch_op.add_column(sa.Column("ingestion_token_hash", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("previous_ingestion_token_hash", sa.String(length=128), nullable=True))
        batch_op.add_column(sa.Column("token_rotated_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("decoys") as batch_op:
        batch_op.drop_column("token_rotated_at")
        batch_op.drop_column("previous_ingestion_token_hash")
        batch_op.drop_column("ingestion_token_hash")
