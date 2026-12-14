import hashlib
import secrets
from datetime import timedelta
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Response
from pydantic import BaseModel, StringConstraints
from sqlalchemy import delete, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as Database

from .config import settings
from .db import database
from .models import Preference, Session, User, now
from .schema import DeleteAccount, Login, Profile, Registration

router = APIRouter(prefix="/auth", tags=["authentication"])
hasher = PasswordHasher()
dummy_hash = hasher.hash(secrets.token_urlsafe(32))
DB = Annotated[Database, Depends(database)]
ACCESS_AGE = timedelta(minutes=15)
REFRESH_AGE = timedelta(days=14)
ACCESS_COOKIE = "vf_access"
REFRESH_COOKIE = "vf_refresh"


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


class NativeTokens(BaseModel):
    access_token: str
    refresh_token: str


class NativeRefresh(BaseModel):
    refresh_token: Annotated[str, StringConstraints(min_length=40, max_length=100)]


def tokens(session: Session) -> NativeTokens:
    access = secrets.token_urlsafe(32)
    refresh = secrets.token_urlsafe(32)
    timestamp = now()
    session.access_hash = digest(access)
    session.refresh_hash = digest(refresh)
    session.access_expires = timestamp + ACCESS_AGE
    session.refresh_expires = timestamp + REFRESH_AGE
    return NativeTokens(access_token=access, refresh_token=refresh)


def issue(session: Session, response: Response) -> None:
    issued = tokens(session)
    cookie = {"httponly": True, "secure": settings().cookie_secure, "samesite": "lax"}
    response.set_cookie(
        ACCESS_COOKIE, issued.access_token, max_age=int(ACCESS_AGE.total_seconds()), path="/api/v1", **cookie
    )
    response.set_cookie(
        REFRESH_COOKIE,
        issued.refresh_token,
        max_age=int(REFRESH_AGE.total_seconds()),
        path="/api/v1/auth",
        **cookie,
    )


def verify(hash_value: str, password: str) -> bool:
    try:
        return hasher.verify(hash_value, password)
    except VerificationError:
        return False


def current_user(
    db: DB,
    token: Annotated[str | None, Cookie(alias=ACCESS_COOKIE)] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    channel = "browser"
    if authorization:
        scheme, _, value = authorization.partition(" ")
        if scheme.casefold() == "bearer":
            token, channel = value, "native"
    if token and len(token) <= 100:
        user = db.scalar(
            select(User)
            .join(Session, Session.user_id == User.id)
            .where(
                Session.access_hash == digest(token),
                Session.access_expires > now(),
                Session.channel == channel,
            )
        )
        if user:
            return user
    raise HTTPException(401, "Sign in to continue.")


Actor = Annotated[User, Depends(current_user)]


@router.post("/register", response_model=Profile, status_code=201)
def register(data: Registration, response: Response, db: DB):
    user = User(name=data.name, email=data.email.casefold(), password_hash=hasher.hash(data.password))
    db.add(user)
    try:
        db.flush()
        session = Session(user_id=user.id)
        issue(session, response)
        db.add_all([session, Preference(user_id=user.id)])
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "This account already exists. Sign in to continue.") from None
    return user


@router.post("/login", response_model=Profile)
def login(data: Login, response: Response, db: DB):
    user = verify_login(db, data)
    session = Session(user_id=user.id)
    issue(session, response)
    db.add(session)
    db.commit()
    return user


def verify_login(db, data: Login) -> User:
    user = db.scalar(select(User).where(User.email == data.email.casefold()))
    if not verify(user.password_hash if user else dummy_hash, data.password) or user is None:
        raise HTTPException(401, "Email or password is incorrect.")
    return user


@router.get("/me", response_model=Profile)
def me(user: Actor):
    return user


@router.post("/refresh", response_model=Profile)
def refresh(response: Response, db: DB, token: Annotated[str | None, Cookie(alias=REFRESH_COOKIE)] = None):
    if not token:
        raise HTTPException(401, "Sign in to continue.")
    # A conditional DELETE makes refresh tokens single use on both PostgreSQL and SQLite.
    user_id = db.scalar(
        delete(Session)
        .where(
            Session.refresh_hash == digest(token),
            Session.refresh_expires > now(),
            Session.channel == "browser",
        )
        .returning(Session.user_id)
    )
    if not user_id:
        raise HTTPException(401, "Session has expired. Sign in again.")
    session = Session(user_id=user_id)
    issue(session, response)
    db.add(session)
    user = db.get(User, user_id)
    db.commit()
    return user


def clear_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path="/api/v1")
    response.delete_cookie(REFRESH_COOKIE, path="/api/v1/auth")


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    db: DB,
    token: Annotated[str | None, Cookie(alias=REFRESH_COOKIE)] = None,
    access: Annotated[str | None, Cookie(alias=ACCESS_COOKIE)] = None,
):
    if token or access:
        predicates = []
        if token:
            predicates.append(Session.refresh_hash == digest(token))
        if access:
            predicates.append(Session.access_hash == digest(access))
        db.execute(delete(Session).where(Session.channel == "browser", or_(*predicates)))
        db.commit()
    clear_cookies(response)


@router.delete("/account", status_code=204)
def delete_account(payload: DeleteAccount, response: Response, user: Actor, db: DB):
    if not verify(user.password_hash, payload.password):
        raise HTTPException(403, "Password is incorrect.")
    db.delete(user)
    db.commit()
    clear_cookies(response)


@router.post("/native/login", response_model=NativeTokens)
def native_login(data: Login, db: DB):
    user = verify_login(db, data)
    session = Session(user_id=user.id, channel="native")
    issued = tokens(session)
    db.add(session)
    db.commit()
    return issued


@router.post("/native/refresh", response_model=NativeTokens)
def native_refresh(data: NativeRefresh, db: DB):
    user_id = db.scalar(
        delete(Session)
        .where(
            Session.channel == "native",
            Session.refresh_hash == digest(data.refresh_token),
            Session.refresh_expires > now(),
        )
        .returning(Session.user_id)
    )
    if not user_id:
        raise HTTPException(401, "Session has expired. Sign in again.")
    session = Session(user_id=user_id, channel="native")
    issued = tokens(session)
    db.add(session)
    db.commit()
    return issued


@router.post("/native/logout", status_code=204)
def native_logout(data: NativeRefresh, db: DB):
    db.execute(
        delete(Session).where(Session.channel == "native", Session.refresh_hash == digest(data.refresh_token))
    )
    db.commit()
