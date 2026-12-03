"""Pagination + allowlisted sorting helpers."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from typing import Any, Generic, TypeVar

from pydantic import BaseModel
from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

T = TypeVar("T")

DEFAULT_LIMIT = 50
MAX_LIMIT = 200


class Page(BaseModel, Generic[T]):
    items: list[T]
    limit: int
    offset: int
    total: int


def clamp_limit(limit: int) -> int:
    return max(1, min(limit, MAX_LIMIT))


def paginate(db: Session, stmt: Select[Any], limit: int, offset: int) -> tuple[Sequence[Any], int]:
    limit = clamp_limit(limit)
    count_stmt = select_count(stmt)
    total = db.execute(count_stmt).scalar() or 0
    exec_stmt = stmt.limit(limit).offset(offset)
    # Single-entity selects (the common case) yield ORM entities directly so
    # callers can use attribute access instead of Row tuples.
    descriptions = stmt.column_descriptions
    if len(descriptions) == 1 and descriptions[0]["entity"] is not None:
        rows: Sequence[Any] = db.execute(exec_stmt).scalars().all()
    else:
        rows = db.execute(exec_stmt).all()
    return rows, int(total)


def select_count(stmt: Select[Any]):
    return select(func.count()).select_from(stmt.order_by(None).subquery())


def apply_sort(
    stmt: Select[Any],
    model: type,
    sort_by: str,
    sort_dir: str,
    allowlist: Iterable[str],
    default: str,
) -> Select[Any]:
    """Sort fields are strictly allowlisted to avoid ORM attribute injection."""
    field = sort_by if sort_by in set(allowlist) else default
    column = getattr(model, field)
    if sort_dir.lower() == "asc":
        return stmt.order_by(column.asc())
    return stmt.order_by(column.desc())
