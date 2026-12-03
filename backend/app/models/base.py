"""Declarative base, portable column types and shared mixins."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from sqlalchemy import MetaData, Numeric
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.types import TypeDecorator

# Explicit constraint/index names keep migrations identical across
# PostgreSQL and SQLite.
convention = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_N_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

TWO_PLACES = Decimal("0.01")
THREE_PLACES = Decimal("0.001")


class Money(TypeDecorator):
    """NUMERIC(14,2) that always yields a 2-dp ``Decimal``.

    On PostgreSQL values already arrive as ``Decimal``; SQLite stores floats,
    so results are re-quantised to avoid binary-float artefacts leaking into
    financial comparisons. Money is ``Decimal`` everywhere in Python.
    """

    impl = Numeric(14, 2)
    cache_ok = True

    def process_result_value(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return None
        return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


class Quantity(TypeDecorator):
    """NUMERIC(14,3) with the same Decimal-safe result handling."""

    impl = Numeric(14, 3)
    cache_ok = True

    def process_result_value(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return None
        return Decimal(str(value)).quantize(THREE_PLACES, rounding=ROUND_HALF_UP)


def utcnow() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=convention)

    def as_dict(self) -> dict[str, Any]:
        return {c.name: getattr(self, c.name) for c in self.__table__.columns}

