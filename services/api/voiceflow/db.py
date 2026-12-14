from collections.abc import Iterator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session

from .config import settings


def make_engine(url: str):
    engine = create_engine(url, pool_pre_ping=True)
    if engine.dialect.name == "sqlite":

        @event.listens_for(engine, "connect")
        def sqlite_constraints(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

    return engine


engine = make_engine(settings().database_url)


def database() -> Iterator[Session]:
    with Session(engine, expire_on_commit=False) as session:
        yield session
