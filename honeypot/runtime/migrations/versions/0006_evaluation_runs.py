"""Create evaluation_runs table for research evaluation and Cowrie comparisons

Revision ID: 0006_evaluation_runs
Revises: 0005_soc_integration_state
Create Date: 2026-12-20 19:05:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006_evaluation_runs"
down_revision: Union[str, Sequence[str], None] = "0005_soc_integration_state"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "evaluation_runs",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("run_id", sa.String(length=64), nullable=False),
        sa.Column("dataset_name", sa.String(length=128), nullable=False),
        sa.Column("dataset_version", sa.String(length=32), nullable=False),
        sa.Column("scenario_file", sa.String(length=128), nullable=False),
        sa.Column("target_mode", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("progress_percent", sa.Float(), nullable=False),
        sa.Column("total_commands", sa.Integer(), nullable=False),
        sa.Column("completed_commands", sa.Integer(), nullable=False),
        sa.Column("model_name", sa.String(length=128), nullable=True),
        sa.Column("model_revision", sa.String(length=64), nullable=True),
        sa.Column("hardware_info_json", sa.Text(), nullable=True),
        sa.Column("config_json", sa.Text(), nullable=True),
        sa.Column("avg_latency_ms", sa.Float(), nullable=True),
        sa.Column("p95_latency_ms", sa.Float(), nullable=True),
        sa.Column("state_consistency_rate", sa.Float(), nullable=True),
        sa.Column("validation_success_rate", sa.Float(), nullable=True),
        sa.Column("fallback_rate", sa.Float(), nullable=True),
        sa.Column("avg_interaction_depth", sa.Float(), nullable=True),
        sa.Column("avg_session_duration_ms", sa.Float(), nullable=True),
        sa.Column("event_capture_completeness", sa.Float(), nullable=True),
        sa.Column("peak_rss_mb", sa.Float(), nullable=True),
        sa.Column("reply_realism_score", sa.Float(), nullable=True),
        sa.Column("realism_notes", sa.Text(), nullable=True),
        sa.Column("reviewed_by", sa.String(length=128), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_evaluation_runs_run_id", "evaluation_runs", ["run_id"], unique=True)
    op.create_index("ix_evaluation_runs_target_mode", "evaluation_runs", ["target_mode"], unique=False)
    op.create_index("ix_evaluation_runs_status", "evaluation_runs", ["status"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_evaluation_runs_status", table_name="evaluation_runs")
    op.drop_index("ix_evaluation_runs_target_mode", table_name="evaluation_runs")
    op.drop_index("ix_evaluation_runs_run_id", table_name="evaluation_runs")
    op.drop_table("evaluation_runs")
