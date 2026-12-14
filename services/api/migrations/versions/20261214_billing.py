"""Persist subscription entitlement and payment deduplication state."""

import sqlalchemy as sa
from alembic import op

revision = "20261214_billing"
down_revision = "20261214_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "subscriptions",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("stripe_customer", sa.String(120), unique=True, nullable=False),
        sa.Column("checkout_id", sa.String(200)),
        sa.Column("state", sa.String(32), nullable=False),
        sa.Column("price_id", sa.String(120)),
        sa.Column("period_end", sa.DateTime(timezone=True)),
    )
    op.create_table(
        "payment_events",
        sa.Column("event_id", sa.String(160), primary_key=True),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("action", sa.String(60), nullable=False),
    )
    op.create_index("ix_audit_logs_user_id", "audit_logs", ["user_id"])


def downgrade():
    op.drop_table("audit_logs")
    op.drop_table("payment_events")
    op.drop_table("subscriptions")
