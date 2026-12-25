"""Payment input schemas (outputs live in schemas/sale.py)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils.money import money

# Payment record statuses (PRD §5.9). No "refunded": refunds are out of the MVP.
PAYMENT_RECORD_STATUSES = {"recorded", "voided"}


class PaymentCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    amount: Decimal = Field(gt=0, le=Decimal("99999999999999"))
    payment_method: str = Field(min_length=2, max_length=40)
    payment_date: datetime | None = None
    payment_reference: str | None = Field(default=None, max_length=150)
    notes: str | None = Field(default=None, max_length=2000)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=100)

    @field_validator("amount", mode="before")
    @classmethod
    def _amount(cls, v):
        return money(v)

    @model_validator(mode="after")
    def _positive(self) -> PaymentCreateIn:
        if self.amount <= Decimal("0.00"):
            raise ValueError("amount must be greater than zero")
        return self


class VoidPaymentIn(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)
