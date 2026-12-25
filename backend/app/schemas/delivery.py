"""Delivery schemas."""

from __future__ import annotations

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.utils.phone import OptionalPhone

DELIVERY_STATUSES = {
    "not_required",
    "pending",
    "preparing",
    "dispatched",
    "delivered",
    "failed",
    "cancelled",
}

# Allowed transitions (MVP state machine; documented in docs/API.md).
DELIVERY_TRANSITIONS: dict[str, set[str]] = {
    "not_required": {"pending", "cancelled"},
    "pending": {"preparing", "dispatched", "delivered", "failed", "cancelled"},
    "preparing": {"dispatched", "delivered", "failed", "cancelled"},
    "dispatched": {"delivered", "failed", "cancelled"},
    "delivered": set(),
    "failed": {"pending", "cancelled"},
    "cancelled": {"pending"},
}


class DeliveryUpdateIn(BaseModel):
    recipient_name: str | None = Field(default=None, max_length=180)
    recipient_phone: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
    address_snapshot: str | None = Field(default=None, max_length=2000)
    expected_delivery_at: datetime | None = None
    notes: str | None = Field(default=None, max_length=5000)

    @model_validator(mode="after")
    def _address(self) -> DeliveryUpdateIn:
        if self.address_snapshot is not None and not self.address_snapshot.strip():
            raise ValueError("address_snapshot must not be blank")
        return self


class DeliveryStatusIn(BaseModel):
    status: str
    notes: str | None = Field(default=None, max_length=5000)

    @field_validator("status")
    @classmethod
    def _status(cls, v: str) -> str:
        v = v.strip().lower()
        if v not in DELIVERY_STATUSES:
            raise ValueError(f"status must be one of {sorted(DELIVERY_STATUSES)}")
        return v


class DeliveryStatusHistoryOut(BaseModel):
    id: UUID
    previous_status: str | None = None
    new_status: str
    notes: str | None = None
    changed_by: UUID | None = None
    created_at: datetime

    model_config = {"from_attributes": True}
