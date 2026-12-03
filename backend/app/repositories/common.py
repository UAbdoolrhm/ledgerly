"""Shared repository helpers."""

from __future__ import annotations

import uuid
from typing import TypeVar

from sqlalchemy import Select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models import Base

T = TypeVar("T", bound=Base)


def tenant_get(
    db: Session,
    model: type[T],
    business_id: uuid.UUID,
    entity_id: uuid.UUID,
    label: str,
    extra: Select | None = None,
) -> T:
    """Fetch a tenant-owned row; cross-tenant access yields 404."""
    stmt = Select(model).where(model.id == entity_id, model.business_id == business_id)
    if extra is not None:
        stmt = stmt.where(extra)
    obj = db.execute(stmt).scalar_one_or_none()
    if obj is None:
        raise NotFoundError(f"{label} not found.")
    return obj
