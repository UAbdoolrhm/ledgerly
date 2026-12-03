"""Shared schema primitives."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Generic, TypeVar

from pydantic import BaseModel, field_validator

from app.utils.money import money

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = {"from_attributes": True}


class PageSchema(BaseModel, Generic[T]):
    items: list[T]
    limit: int
    offset: int
    total: int


class MoneyIn(BaseModel):
    """Mixin normalising every incoming money value to a 2-dp Decimal."""

    @field_validator(
        "*",
        mode="before",
        check_fields=False,
    )
    @classmethod
    def _coerce_money(cls, v):  # pragma: no cover - overridden per model
        return v


def coerce_money(value: object) -> Decimal:
    return money(value)  # type: ignore[arg-type]


class StatusOut(BaseModel):
    status: str


class MessageOut(BaseModel):
    message: str


class Timestamped(ORMModel):
    created_at: datetime
