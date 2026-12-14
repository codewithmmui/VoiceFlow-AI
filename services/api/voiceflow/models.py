from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Identity:
    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, nullable=False)


class Owned:
    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


class User(Identity, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(254), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String(32), default="user")


class Preference(Owned, Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    save_history: Mapped[bool] = mapped_column(Boolean, default=False)


class Session(Identity, Owned, Base):
    __tablename__ = "user_sessions"

    channel: Mapped[str] = mapped_column(String(12), default="browser")
    access_hash: Mapped[str] = mapped_column(String(64), unique=True)
    refresh_hash: Mapped[str] = mapped_column(String(64), unique=True)
    access_expires: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    refresh_expires: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Dictionary(Identity, Owned, Base):
    __tablename__ = "dictionary_entries"
    __table_args__ = (UniqueConstraint("user_id", "trigger_key"),)

    trigger: Mapped[str] = mapped_column(String(160))
    trigger_key: Mapped[str] = mapped_column(String(480))
    replacement: Mapped[str] = mapped_column(String(240))
    category: Mapped[str] = mapped_column(String(60), default="")


class Snippet(Identity, Owned, Base):
    __tablename__ = "snippets"
    __table_args__ = (UniqueConstraint("user_id", "trigger_key"),)

    trigger: Mapped[str] = mapped_column(String(160))
    trigger_key: Mapped[str] = mapped_column(String(480))
    replacement: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(60), default="")


class Transcript(Identity, Owned, Base):
    __tablename__ = "transcriptions"
    __table_args__ = (Index("ix_transcriptions_user_created", "user_id", "created_at"),)

    raw: Mapped[str] = mapped_column(Text)
    formatted: Mapped[str] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(12))
    style: Mapped[str] = mapped_column(String(30))
    provider: Mapped[str] = mapped_column(String(32))
    model: Mapped[str] = mapped_column(String(200))
    word_count: Mapped[int] = mapped_column(Integer)
    duration: Mapped[float] = mapped_column(Float)
    favorite: Mapped[bool] = mapped_column(Boolean, default=False)


class Usage(Identity, Owned, Base):
    __tablename__ = "usage_records"
    __table_args__ = (Index("ix_usage_records_user_created", "user_id", "created_at"),)

    duration: Mapped[float] = mapped_column(Float)
    word_count: Mapped[int] = mapped_column(Integer, default=0)


class Subscription(Base):
    __tablename__ = "subscriptions"

    user_id: Mapped[UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    stripe_customer: Mapped[str] = mapped_column(String(120), unique=True)
    checkout_id: Mapped[str | None] = mapped_column(String(200))
    state: Mapped[str] = mapped_column(String(32), default="free")
    price_id: Mapped[str | None] = mapped_column(String(120))
    period_end: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class PaymentEvent(Base):
    __tablename__ = "payment_events"

    event_id: Mapped[str] = mapped_column(String(160), primary_key=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AuditLog(Identity, Owned, Base):
    __tablename__ = "audit_logs"

    action: Mapped[str] = mapped_column(String(60))


class VoiceNote(Identity, Owned, Base):
    __tablename__ = "voice_notes"

    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text)
    tag: Mapped[str] = mapped_column(String(60), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)


class ModelCall(Identity, Owned, Base):
    __tablename__ = "provider_usage"
    __table_args__ = (Index("ix_provider_usage_user_created", "user_id", "created_at"),)

    operation: Mapped[str] = mapped_column(String(32))
