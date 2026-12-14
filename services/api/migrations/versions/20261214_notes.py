"""Persist scratchpad notes and bound manual model requests."""

import sqlalchemy as sa
from alembic import op

revision = "20261214_notes"
down_revision = "20261214_billing"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "voice_notes",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("tag", sa.String(60), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_voice_notes_user_id", "voice_notes", ["user_id"])
    op.create_table(
        "provider_usage",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("operation", sa.String(32), nullable=False),
    )
    op.create_index("ix_provider_usage_user_id", "provider_usage", ["user_id"])
    op.create_index("ix_provider_usage_user_created", "provider_usage", ["user_id", "created_at"])


def downgrade():
    op.drop_table("provider_usage")
    op.drop_table("voice_notes")
