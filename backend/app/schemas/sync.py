"""Sync protocol schemas (see docs/API.md §Sync)."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

SUPPORTED_OPERATIONS = {
    "customer.create",
    "product.create",
    "sale.create",
    "payment.create",
}


class SyncOpIn(BaseModel):
    idempotency_key: str = Field(min_length=8, max_length=100)
    operation_type: str
    entity_type: str
    payload: dict[str, Any] = Field(default_factory=dict)
    entity_id: UUID | None = None
    created_at: datetime | None = None  # client clock; advisory only

    @field_validator("operation_type")
    @classmethod
    def _op(cls, v: str) -> str:
        v = v.strip().lower()
        if v not in SUPPORTED_OPERATIONS:
            raise ValueError(
                f"unsupported operation_type; supported: {sorted(SUPPORTED_OPERATIONS)}"
            )
        return v


class PushIn(BaseModel):
    operations: list[SyncOpIn] = Field(min_length=1, max_length=100)


class SyncOpResultOut(BaseModel):
    idempotency_key: str
    status: str  # applied | duplicate | error
    operation_type: str
    entity_type: str | None = None
    entity_id: str | None = None
    error: dict[str, Any] | None = None


class PushOut(BaseModel):
    results: list[SyncOpResultOut]
    applied: int
    duplicates: int
    errors: int


class SyncChangeOut(BaseModel):
    entity_type: str
    entity_id: str
    operation: str  # created | updated
    updated_at: datetime
    data: dict[str, Any]


class PullOut(BaseModel):
    changes: list[SyncChangeOut]
    cursor: str
    has_more: bool
    server_time: datetime


class SyncStatusOut(BaseModel):
    server_time: datetime
    entity_counts: dict[str, int]
    latest_updated_at: datetime | None = None
    next_cursor: str | None = None
    supported_operations: list[str]
