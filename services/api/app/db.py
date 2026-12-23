"""Optional PostgreSQL session plumbing for authenticated saved-estimate APIs.

The public catalog and calculation endpoints remain usable without a database. Database access is
configured only when DATABASE_URL is present, and schema changes are applied with Alembic.
"""

from __future__ import annotations

import os
from collections.abc import Generator
from functools import lru_cache

from fastapi import HTTPException
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker


class Base(DeclarativeBase):
    """Base for user, team, invitation, and saved-estimate tables."""


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise HTTPException(status_code=503, detail="Saved estimates are not configured.")
    return create_engine(database_url, pool_pre_ping=True, pool_recycle=300)


@lru_cache(maxsize=1)
def get_session_factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    """Yield a request-scoped database session; callers own transaction boundaries."""

    factory = get_session_factory()
    with factory() as session:
        yield session
