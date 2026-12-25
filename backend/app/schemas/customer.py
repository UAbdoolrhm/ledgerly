"""Customer schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.utils.phone import OptionalPhone


class CustomerActionIn(BaseModel):
    """Action envelope for POST /customers/{id} (currently: restore)."""

    action: Literal["restore"]


class CustomerCreateIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=180)
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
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
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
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


class CustomerListItemOut(CustomerOut):
    """A customer-list row with the totals PRD Screen 7 shows."""

    total_purchases: Decimal = Decimal("0.00")
    outstanding_balance: Decimal = Decimal("0.00")
    last_purchase_at: date | None = None


class CustomerSummaryOut(BaseModel):
    customer: CustomerOut
    total_purchases: Decimal
    total_amount_paid: Decimal
    outstanding_balance: Decimal
    sale_count: int
    most_recent_purchase: date | None = None
    last_reminder_at: datetime | None = None


class StatementBusinessOut(BaseModel):
    name: str
    phone_number: str | None = None
    email: str | None = None
    address: str | None = None
    currency_code: str


class StatementEntryOut(BaseModel):
    date: date
    type: Literal["sale", "payment"]
    reference: str
    sale_id: UUID
    description: str
    charge: Decimal
    credit: Decimal
    balance: Decimal


class CustomerStatementOut(BaseModel):
    """PRD §10.3 — sales (charges) and payments (credits) in a date range."""

    customer: CustomerOut
    business: StatementBusinessOut
    date_from: date | None = None
    date_to: date
    opening_balance: Decimal
    total_charges: Decimal
    total_credits: Decimal
    closing_balance: Decimal
    entries: list[StatementEntryOut]
    generated_at: datetime


class ReminderOut(BaseModel):
    """A prepared balance reminder. The user sends it; the server never does."""

    customer_id: UUID
    balance: Decimal
    currency_code: str
    message: str
    whatsapp_url: str | None = None
    prepared_at: datetime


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
