from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from .auth import DB, Actor
from .models import Dictionary, Preference, Snippet, Transcript, Usage, VoiceNote
from .schema import DictionaryInput, Preferences, Result, SnippetInput, TermView

router = APIRouter(tags=["personalization"])


def term_query(model, user):
    return select(model).where(model.user_id == user.id)


def find_owned(db, model, user, entry_id):
    entry = db.scalar(term_query(model, user).where(model.id == entry_id))
    if entry is None:
        raise HTTPException(404, "Entry not found.")
    return entry


def term_list(db, model, user, search):
    query = term_query(model, user)
    if search:
        query = query.where(
            model.trigger.icontains(search, autoescape=True)
            | model.replacement.icontains(search, autoescape=True)
        )
    return list(db.scalars(query.order_by(model.trigger_key).limit(1000)))


def save_term(db, model, user, data, entry_id=None):
    entry = find_owned(db, model, user, entry_id) if entry_id else model(user_id=user.id)
    entry.trigger = data.trigger
    entry.trigger_key = data.trigger.casefold()
    entry.replacement = data.replacement
    entry.category = data.category
    db.add(entry)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This trigger already exists in your account.") from None
    return entry


@router.get("/dictionary", response_model=list[TermView])
def dictionary(user: Actor, db: DB, q: str = Query("", max_length=160)):
    return term_list(db, Dictionary, user, q)


@router.post("/dictionary", status_code=201, response_model=TermView)
def add_dictionary(data: DictionaryInput, user: Actor, db: DB):
    return save_term(db, Dictionary, user, data)


@router.patch("/dictionary/{entry_id}", response_model=TermView)
def update_dictionary(entry_id: UUID, data: DictionaryInput, user: Actor, db: DB):
    return save_term(db, Dictionary, user, data, entry_id)


@router.delete("/dictionary/{entry_id}", status_code=204)
def delete_dictionary(entry_id: UUID, user: Actor, db: DB):
    db.delete(find_owned(db, Dictionary, user, entry_id))
    db.commit()


@router.get("/snippets", response_model=list[TermView])
def snippets(user: Actor, db: DB, q: str = Query("", max_length=160)):
    return term_list(db, Snippet, user, q)


@router.post("/snippets", status_code=201, response_model=TermView)
def add_snippet(data: SnippetInput, user: Actor, db: DB):
    return save_term(db, Snippet, user, data)


@router.patch("/snippets/{entry_id}", response_model=TermView)
def update_snippet(entry_id: UUID, data: SnippetInput, user: Actor, db: DB):
    return save_term(db, Snippet, user, data, entry_id)


@router.delete("/snippets/{entry_id}", status_code=204)
def delete_snippet(entry_id: UUID, user: Actor, db: DB):
    db.delete(find_owned(db, Snippet, user, entry_id))
    db.commit()


@router.get("/settings", response_model=Preferences)
def get_settings(user: Actor, db: DB):
    return db.get(Preference, user.id)


@router.patch("/settings", response_model=Preferences)
def update_settings(data: Preferences, user: Actor, db: DB):
    preference = db.get(Preference, user.id)
    preference.save_history = data.save_history
    db.commit()
    return preference


@router.delete("/settings/history", status_code=204)
def clear_history(user: Actor, db: DB):
    db.execute(delete(Transcript).where(Transcript.user_id == user.id))
    db.commit()


@router.get("/settings/export")
def export_account(user: Actor, db: DB):
    return {
        "account": {"id": user.id, "name": user.name, "email": user.email},
        "preferences": Preferences.model_validate(db.get(Preference, user.id), from_attributes=True),
        "transcriptions": [Result.model_validate(item) for item in db.scalars(term_query(Transcript, user))],
        "dictionary": [TermView.model_validate(item) for item in db.scalars(term_query(Dictionary, user))],
        "snippets": [TermView.model_validate(item) for item in db.scalars(term_query(Snippet, user))],
        "notes": [
            {
                "id": note.id,
                "title": note.title,
                "body": note.body,
                "tag": note.tag,
                "created_at": note.created_at,
            }
            for note in db.scalars(term_query(VoiceNote, user))
        ],
        "usage": [
            {"at": row.created_at, "seconds": row.duration, "words": row.word_count}
            for row in db.scalars(term_query(Usage, user))
        ],
    }
