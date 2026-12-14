import asyncio
from datetime import datetime, timedelta
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy import func, select, update
from starlette.concurrency import run_in_threadpool

from .auth import DB, Actor
from .billing import allowance
from .config import settings
from .formatting import MODES, Formatted, apply_dictionary, expand_snippet, word_count
from .media import MediaError, normalize
from .models import Dictionary, Preference, Snippet, Transcript, Usage, User, now
from .notes import manual_ai_ready, reserve_model_call
from .personal import find_owned, term_query
from .providers import LANGUAGES, Pipeline, ProviderError
from .schema import FormatRequest, HistoryEdit, Intensity, Result, Style, UsageResponse

router = APIRouter(tags=["dictation"])


@router.get("/dictation/capabilities")
def capabilities(request: Request):
    pipeline: Pipeline = request.app.state.pipeline
    config = settings()
    return {
        "ready": pipeline.ready,
        "provider": config.speech_provider,
        "ai_cleanup": config.speech_provider == "openai" and bool(config.openai_format_model),
        "languages": LANGUAGES if pipeline.ready else {},
        "max_seconds": config.max_audio_seconds,
        "max_bytes": config.max_upload_bytes,
    }


def reserve_usage(db, user, duration):
    # Take a write lock across the check and insert to serialize reservations for this account.
    db.execute(update(User).where(User.id == user.id).values(id=User.id))
    start_of_day = now().replace(hour=0, minute=0, second=0, microsecond=0)
    seconds = db.scalar(
        select(func.coalesce(func.sum(Usage.duration), 0)).where(
            Usage.user_id == user.id, Usage.created_at >= start_of_day
        )
    )
    if seconds + duration > allowance(db, user.id):
        raise HTTPException(429, "Daily dictation allowance reached. It resets at midnight UTC.")
    record = Usage(user_id=user.id, duration=duration)
    db.add(record)
    db.commit()
    return record


async def disconnect(request: Request) -> None:
    while not await request.is_disconnected():
        await asyncio.sleep(0.15)


async def inference(request: Request, pipeline: Pipeline, wav: bytes, language: str):
    recognition = asyncio.create_task(pipeline.speech(wav, language))
    disconnected = asyncio.create_task(disconnect(request))
    try:
        completed, _ = await asyncio.wait((recognition, disconnected), return_when=asyncio.FIRST_COMPLETED)
        if recognition in completed:
            return recognition.result()
        raise HTTPException(499, "The recording was cancelled.")
    finally:
        for task in (recognition, disconnected):
            if not task.done():
                task.cancel()
        await asyncio.gather(recognition, disconnected, return_exceptions=True)


@router.post("/ai/transcribe", response_model=Result)
@router.post("/dictation/upload", response_model=Result)
async def transcribe(
    request: Request,
    user: Actor,
    db: DB,
    audio: Annotated[UploadFile, File()],
    language: Annotated[str, Form(max_length=12)] = "auto",
    style: Annotated[Style, Form()] = "smart",
    intensity: Annotated[Intensity, Form()] = "balanced",
    instructions: Annotated[str, Form(max_length=1000)] = "",
):
    pipeline: Pipeline = request.app.state.pipeline
    if language not in LANGUAGES:
        raise HTTPException(422, "Select an available language.")
    if not pipeline.ready:
        raise HTTPException(503, "Speech recognition needs a configured server provider.")
    try:
        wav, duration = await normalize(await audio.read(settings().max_upload_bytes + 1))
    except MediaError as error:
        raise HTTPException(422, str(error)) from None
    except OSError:
        raise HTTPException(503, "The server audio decoder is unavailable.") from None
    finally:
        await audio.close()

    usage = await run_in_threadpool(reserve_usage, db, user, duration)
    try:
        speech = await inference(request, pipeline, wav, language)
    except (ProviderError, HTTPException) as error:
        db.delete(usage)
        db.commit()
        if isinstance(error, HTTPException):
            raise
        raise HTTPException(502, str(error)) from None

    raw = speech.text
    if style == "raw" or intensity == "off":
        output = Formatted(raw, "off")
    else:
        snippet = expand_snippet(raw, db.scalars(term_query(Snippet, user).limit(1000)))
        corrected = apply_dictionary(raw, db.scalars(term_query(Dictionary, user).limit(1000)))
        output = (
            Formatted(snippet, "snippet")
            if snippet is not None
            else await pipeline.format(corrected, style, intensity, instructions)
        )

    result = Result(
        raw=raw,
        formatted=output.text,
        created_at=now(),
        language=speech.language,
        style=style,
        provider=speech.provider,
        model=speech.model,
        word_count=word_count(output.text),
        duration=duration,
        format_status=output.status,
    )
    usage.word_count = result.word_count
    # Serialize the consent check with concurrent preference updates.
    preference = db.scalar(select(Preference).where(Preference.user_id == user.id).with_for_update())
    if preference and preference.save_history:
        transcript = Transcript(user_id=user.id, **result.model_dump(exclude={"id", "format_status"}))
        db.add(transcript)
        db.flush()
        result.id = transcript.id
    db.commit()
    return result


@router.post("/ai/format")
async def format_text(data: FormatRequest, request: Request, user: Actor, db: DB):
    if manual_ai_ready() and data.style != "raw" and data.intensity != "off":
        await run_in_threadpool(reserve_model_call, db, user.id, "format")
    output = await request.app.state.pipeline.format(data.text, data.style, data.intensity, data.instructions)
    return {"formatted": output.text, "format_status": output.status}


@router.get("/styles")
def styles(_user: Actor):
    return {"raw": "Return provider speech verbatim.", **MODES}


@router.get("/dictation/history", response_model=list[Result])
def history(
    user: Actor,
    db: DB,
    q: str = Query("", max_length=200),
    offset: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    since: datetime | None = None,
    until: datetime | None = None,
):
    query = term_query(Transcript, user)
    if q:
        query = query.where(
            Transcript.raw.icontains(q, autoescape=True) | Transcript.formatted.icontains(q, autoescape=True)
        )
    if since:
        query = query.where(Transcript.created_at >= since)
    if until:
        query = query.where(Transcript.created_at < until)
    return list(
        db.scalars(query.order_by(Transcript.created_at.desc(), Transcript.id).offset(offset).limit(limit))
    )


@router.get("/dictation/{entry_id}", response_model=Result)
def get_transcript(entry_id: UUID, user: Actor, db: DB):
    return find_owned(db, Transcript, user, entry_id)


@router.patch("/dictation/{entry_id}", response_model=Result)
def update_transcript(entry_id: UUID, data: HistoryEdit, user: Actor, db: DB):
    transcript = find_owned(db, Transcript, user, entry_id)
    if data.formatted is not None:
        transcript.formatted = data.formatted
        transcript.word_count = word_count(data.formatted)
    if data.favorite is not None:
        transcript.favorite = data.favorite
    db.commit()
    return transcript


@router.delete("/dictation/{entry_id}", status_code=204)
def delete_transcript(entry_id: UUID, user: Actor, db: DB):
    db.delete(find_owned(db, Transcript, user, entry_id))
    db.commit()


@router.post("/dictation/{entry_id}/regenerate", response_model=Result)
async def regenerate(entry_id: UUID, request: Request, user: Actor, db: DB):
    transcript = find_owned(db, Transcript, user, entry_id)
    if manual_ai_ready() and transcript.style != "raw":
        await run_in_threadpool(reserve_model_call, db, user.id, "regenerate")
    result = await request.app.state.pipeline.format(transcript.raw, transcript.style, "balanced")
    transcript.formatted = result.text
    transcript.word_count = word_count(result.text)
    db.commit()
    return Result.model_validate(transcript).model_copy(update={"format_status": result.status})


@router.get("/usage", response_model=UsageResponse)
@router.get("/analytics", response_model=UsageResponse)
def usage(user: Actor, db: DB):
    start = now().replace(hour=0, minute=0, second=0, microsecond=0)
    today = db.scalar(
        select(func.coalesce(func.sum(Usage.duration), 0)).where(
            Usage.user_id == user.id, Usage.created_at >= start
        )
    )
    words, duration = db.execute(
        select(
            func.coalesce(func.sum(Usage.word_count), 0), func.coalesce(func.sum(Usage.duration), 0)
        ).where(Usage.user_id == user.id, Usage.word_count > 0)
    ).one()
    days = {(start - timedelta(days=day)).date().isoformat(): 0 for day in range(6, -1, -1)}
    for row in db.scalars(term_query(Usage, user).where(Usage.created_at >= start - timedelta(days=6))):
        date = row.created_at.date().isoformat()
        if date in days:
            days[date] += row.word_count
    return UsageResponse(
        words=words,
        duration=duration,
        today_seconds=today,
        daily_limit_seconds=allowance(db, user.id),
        estimated_minutes_saved=round(max(0, words / 40 - duration / 60), 1),
        average_wpm=round(words * 60 / duration) if duration else 0,
        activity=[{"date": day, "words": count} for day, count in days.items()],
    )
