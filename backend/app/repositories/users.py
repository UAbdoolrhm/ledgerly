"""User repository."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import User


def get_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_by_email(db: Session, email: str) -> User | None:
    stmt = select(User).where(User.email == email.lower().strip(), User.deleted_at.is_(None))
    return db.execute(stmt).scalar_one_or_none()


def create(db: Session, **fields) -> User:
    user = User(**fields)
    db.add(user)
    db.flush()
    return user
