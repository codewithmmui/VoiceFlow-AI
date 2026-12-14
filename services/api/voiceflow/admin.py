from datetime import timedelta

from fastapi import APIRouter, HTTPException
from sqlalchemy import func, select

from .auth import Actor, DB
from .config import settings
from .models import AuditLog, Subscription, Usage, User, now

router = APIRouter(prefix="/admin", tags=["administration"])


@router.get("/overview")
def overview(user: Actor, db: DB):
    if user.role != "platform_admin":
        raise HTTPException(403, "Platform administrator access is required.")
    start = now() - timedelta(days=30)
    registered = db.scalar(select(func.count()).select_from(User))
    active = db.scalar(
        select(func.count(func.distinct(Usage.user_id))).where(
            Usage.created_at >= start, Usage.word_count > 0
        )
    )
    sessions, duration, words = db.execute(
        select(
            func.count(Usage.id),
            func.coalesce(func.sum(Usage.duration), 0),
            func.coalesce(func.sum(Usage.word_count), 0),
        ).where(Usage.created_at >= start, Usage.word_count > 0)
    ).one()
    subscriptions = dict(
        db.execute(select(Subscription.state, func.count(Subscription.user_id)).group_by(Subscription.state))
        .tuples()
        .all()
    )
    db.add(AuditLog(user_id=user.id, action="admin.overview.read"))
    db.commit()
    return {
        "registered_accounts": registered,
        "active_accounts_30d": active,
        "dictations_30d": sessions,
        "audio_seconds_30d": duration,
        "words_30d": words,
        "subscriptions": subscriptions,
        "speech_provider": settings().speech_provider,
    }
