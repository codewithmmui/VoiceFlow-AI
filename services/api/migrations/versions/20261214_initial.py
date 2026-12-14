"""Create users, sessions, settings, vocabulary, transcripts, and usage."""

import sqlalchemy as sa
from alembic import op

revision = "20261214_initial"
down_revision = None
branch_labels = None
depends_on = None


def identity():
    return (
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )


def owner(primary_key=False):
    return sa.Column(
        "user_id",
        sa.Uuid(),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        primary_key=primary_key,
    )


def upgrade():
    op.create_table(
        "users",
        *identity(),
        sa.Column("email", sa.String(254), nullable=False, unique=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
    )
    op.create_table(
        "user_preferences",
        owner(primary_key=True),
        sa.Column("save_history", sa.Boolean(), nullable=False),
    )
    op.create_table(
        "user_sessions",
        *identity(),
        owner(),
        sa.Column("channel", sa.String(12), nullable=False),
        sa.Column("access_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("refresh_hash", sa.String(64), nullable=False, unique=True),
        sa.Column("access_expires", sa.DateTime(timezone=True), nullable=False),
        sa.Column("refresh_expires", sa.DateTime(timezone=True), nullable=False),
    )
    for table, replacement in (("dictionary_entries", sa.String(240)), ("snippets", sa.Text())):
        op.create_table(
            table,
            *identity(),
            owner(),
            sa.Column("trigger", sa.String(160), nullable=False),
            sa.Column("trigger_key", sa.String(480), nullable=False),
            sa.Column("replacement", replacement, nullable=False),
            sa.Column("category", sa.String(60), nullable=False),
            sa.UniqueConstraint("user_id", "trigger_key"),
        )
    op.create_table(
        "transcriptions",
        *identity(),
        owner(),
        sa.Column("raw", sa.Text(), nullable=False),
        sa.Column("formatted", sa.Text(), nullable=False),
        sa.Column("language", sa.String(12), nullable=False),
        sa.Column("style", sa.String(30), nullable=False),
        sa.Column("provider", sa.String(32), nullable=False),
        sa.Column("model", sa.String(200), nullable=False),
        sa.Column("word_count", sa.Integer(), nullable=False),
        sa.Column("duration", sa.Float(), nullable=False),
        sa.Column("favorite", sa.Boolean(), nullable=False),
    )
    op.create_table(
        "usage_records",
        *identity(),
        owner(),
        sa.Column("duration", sa.Float(), nullable=False),
        sa.Column("word_count", sa.Integer(), nullable=False),
    )
    for table in ("user_sessions", "dictionary_entries", "snippets", "transcriptions", "usage_records"):
        op.create_index(f"ix_{table}_user_id", table, ["user_id"])
    for table in ("transcriptions", "usage_records"):
        op.create_index(f"ix_{table}_user_created", table, ["user_id", "created_at"])


def downgrade():
    for table in (
        "usage_records",
        "transcriptions",
        "snippets",
        "dictionary_entries",
        "user_sessions",
        "user_preferences",
        "users",
    ):
        op.drop_table(table)
