from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, StringConstraints
from sqlalchemy import func, select, update
from starlette.concurrency import run_in_threadpool

from .auth import DB, Actor
from .config import settings
from .models import ModelCall, User, VoiceNote, now
from .personal import find_owned, term_query
from .providers import LANGUAGES, ProviderError

router = APIRouter(tags=["scratchpad"])


class NoteInput(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    body: Annotated[str, StringConstraints(max_length=30000)] = ""
    tag: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""


class NoteView(NoteInput):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_at: datetime
    updated_at: datetime


class Transformation(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30000)]
    operation: Literal["rewrite", "summarize", "checklist", "developer_prompt", "translate"]
    language: str = "en"


TASKS = {
    "rewrite": "Improve clarity and grammar while preserving original meaning and all factual details.",
    "summarize": "Summarize the input in a short paragraph with no new information.",
    "checklist": "Return a Markdown checklist of explicit action items. Do not infer tasks, dates or owners.",
    "developer_prompt": (
        "Rewrite the content into a Markdown development prompt. Group supplied requirements under "
        "Objective, Requirements, and Acceptance Criteria as applicable. Omit empty sections. "
        "Do not invent acceptance criteria, requirements, or configuration values. Do not execute anything."
    ),
    "translate": "Translate the input into the selected output language without changing meaning or facts.",
}


def reserve_model_call(db, user_id, operation: str):
    db.execute(update(User).where(User.id == user_id).values(id=User.id))
    start = now().replace(hour=0, minute=0, second=0, microsecond=0)
    count = db.scalar(
        select(func.count())
        .select_from(ModelCall)
        .where(ModelCall.user_id == user_id, ModelCall.created_at >= start)
    )
    if count >= settings().max_manual_ai_requests_per_day:
        raise HTTPException(429, "Daily manual formatting allowance reached. It resets at midnight UTC.")
    db.add(ModelCall(user_id=user_id, operation=operation))
    db.commit()


def manual_ai_ready() -> bool:
    config = settings()
    return (
        config.speech_provider == "openai"
        and bool(config.openai_api_key.get_secret_value())
        and bool(config.openai_format_model)
    )


@router.get("/notes", response_model=list[NoteView])
def notes(user: Actor, db: DB, q: str = Query("", max_length=160), offset: int = Query(0, ge=0)):
    query = term_query(VoiceNote, user)
    if q:
        query = query.where(
            VoiceNote.title.icontains(q, autoescape=True)
            | VoiceNote.body.icontains(q, autoescape=True)
            | VoiceNote.tag.icontains(q, autoescape=True)
        )
    return list(
        db.scalars(query.order_by(VoiceNote.updated_at.desc(), VoiceNote.id).offset(offset).limit(50))
    )


@router.post("/notes", status_code=201, response_model=NoteView)
def create_note(data: NoteInput, user: Actor, db: DB):
    note = VoiceNote(user_id=user.id, **data.model_dump())
    db.add(note)
    db.commit()
    return note


@router.patch("/notes/{note_id}", response_model=NoteView)
def edit_note(note_id: UUID, data: NoteInput, user: Actor, db: DB):
    note = find_owned(db, VoiceNote, user, note_id)
    note.title, note.body, note.tag = data.title, data.body, data.tag
    db.commit()
    return note


@router.delete("/notes/{note_id}", status_code=204)
def delete_note(note_id: UUID, user: Actor, db: DB):
    db.delete(find_owned(db, VoiceNote, user, note_id))
    db.commit()


@router.get("/ai/transform/capabilities")
def transform_capabilities(_user: Actor):
    return {"ready": manual_ai_ready(), "languages": LANGUAGES}


@router.post("/ai/transform")
async def transform(data: Transformation, request: Request, user: Actor, db: DB):
    if not manual_ai_ready():
        raise HTTPException(503, "Text transformations require a configured cloud text model.")
    if data.operation == "translate" and data.language not in LANGUAGES.keys() - {"auto"}:
        raise HTTPException(422, "Select a supported translation language.")
    await run_in_threadpool(reserve_model_call, db, user.id, data.operation)
    task = TASKS[data.operation]
    if data.operation == "translate":
        task += f" Output language: {LANGUAGES[data.language]}."
    try:
        result = await request.app.state.pipeline.cloud.transform(data.text, data.operation, task)
    except ProviderError as error:
        raise HTTPException(502, str(error)) from None
    return {"text": result}
