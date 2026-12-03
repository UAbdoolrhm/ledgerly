"""Customer schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator


class CustomerActionIn(BaseModel):
    """Action envelope for POST /customers/{id} (currently: restore)."""

    action: Literal["restore"]


class CustomerCreateIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=180)
    phone_number: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    address: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=5000)

    @field_validator("full_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("full_name must not be blank")
        return v


class CustomerUpdateIn(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=180)
    phone_number: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    address: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=5000)


class CustomerOut(BaseModel):
    id: UUID
    full_name: str
    phone_number: str | None = None
    email: str | None = None
    address: str | None = None
    notes: str | None = None
    archived_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class CustomerSummaryOut(BaseModel):
    customer: CustomerOut
    total_purchases: Decimal
    total_amount_paid: Decimal
    outstanding_balance: Decimal
    sale_count: int
    most_recent_purchase: date | None = None


class CustomerSaleOut(BaseModel):
    id: UUID
    transaction_number: str
    sale_date: date
    total_amount: Decimal
    amount_paid: Decimal
    balance: Decimal
    payment_status: str
    status: str
    created_at: datetime
