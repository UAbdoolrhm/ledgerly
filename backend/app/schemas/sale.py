"""Sale, sale-item and receipt schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.utils.money import money
from app.utils.phone import OptionalPhone

PAYMENT_STATUSES = {"unpaid", "partially_paid", "paid"}
SALE_STATUSES = {"draft", "completed", "voided"}


class SaleItemIn(BaseModel):
    # Unknown fields are rejected so a client/server naming mismatch fails loudly
    # instead of silently dropping data (e.g. an order discount).
    model_config = ConfigDict(extra="forbid")

    product_id: UUID | None = None
    product_name: str | None = Field(default=None, max_length=180)
    quantity: Decimal = Field(gt=0, le=Decimal("999999999"))
    unit: str | None = Field(default=None, max_length=40)
    unit_price: Decimal | None = Field(default=None, ge=0)
    discount_amount: Decimal = Field(default=Decimal("0"), ge=0)

    @field_validator("quantity", "unit_price", "discount_amount", mode="before")
    @classmethod
    def _dec(cls, v):
        if v is None:
            return v
        if isinstance(v, (int, float, str, Decimal)):
            return Decimal(str(v)) if not isinstance(v, Decimal) else v
        return v

    @field_validator("discount_amount", mode="before")
    @classmethod
    def _disc(cls, v):
        return money(v) if v is not None else v

    @field_validator("product_name")
    @classmethod
    def _strip_name(cls, v: str | None) -> str | None:
        return v.strip() if v else v

    @model_validator(mode="after")
    def _require_identity(self) -> SaleItemIn:
        if self.product_id is None and not self.product_name:
            raise ValueError("Each item needs either product_id or product_name (custom item)")
        return self


class SaleCreateIn(BaseModel):
    # Unknown fields are rejected so a client/server naming mismatch fails loudly
    # instead of silently dropping data (e.g. an order discount).
    model_config = ConfigDict(extra="forbid")

    customer_id: UUID | None = None
    sale_date: date | None = None
    items: list[SaleItemIn] = Field(min_length=1, max_length=200)
    discount_amount: Decimal = Field(default=Decimal("0"), ge=0)
    notes: str | None = Field(default=None, max_length=5000)
    status: str = Field(default="completed")

    # Initial payment
    amount_paid: Decimal = Field(default=Decimal("0"), ge=0)
    payment_method: str | None = Field(default=None, max_length=40)
    payment_reference: str | None = Field(default=None, max_length=150)
    payment_date: datetime | None = None

    # Delivery
    delivery_required: bool = False
    delivery_address: str | None = Field(default=None, max_length=2000)
    delivery_recipient_name: str | None = Field(default=None, max_length=180)
    delivery_recipient_phone: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
    expected_delivery_at: datetime | None = None

    # Idempotency (body alternative to the Idempotency-Key header)
    idempotency_key: str | None = Field(default=None, min_length=8, max_length=100)

    @field_validator("discount_amount", "amount_paid", mode="before")
    @classmethod
    def _money(cls, v):
        return money(v) if v is not None else v

    @field_validator("status")
    @classmethod
    def _status(cls, v: str) -> str:
        if v not in SALE_STATUSES:
            raise ValueError("status must be draft or completed")
        return v

    @model_validator(mode="after")
    def _check(self) -> SaleCreateIn:
        if self.amount_paid > Decimal("0.00") and not self.payment_method:
            raise ValueError("payment_method is required when amount_paid is greater than zero")
        if self.delivery_required and not self.delivery_address:
            raise ValueError("delivery_address is required when delivery is requested")
        for item in self.items:
            if item.discount_amount > Decimal("0") and item.unit_price is None:
                raise ValueError("unit_price is required to apply a line discount")
        return self


class SaleItemOut(BaseModel):
    id: UUID
    product_id: UUID | None = None
    product_name_snapshot: str
    sku_snapshot: str | None = None
    quantity: Decimal
    unit: str
    unit_price: Decimal
    discount_amount: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class PaymentOut(BaseModel):
    id: UUID
    sale_id: UUID
    amount: Decimal
    currency_code: str
    payment_method: str
    payment_reference: str | None = None
    payment_date: datetime
    status: str
    notes: str | None = None
    recorded_by: UUID | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class DeliveryOut(BaseModel):
    id: UUID
    sale_id: UUID
    status: str
    recipient_name: str | None = None
    recipient_phone: str | None = None
    address_snapshot: str | None = None
    expected_delivery_at: datetime | None = None
    delivered_at: datetime | None = None
    notes: str | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SaleStatusHistoryOut(BaseModel):
    id: UUID
    previous_status: str | None = None
    new_status: str
    reason: str | None = None
    changed_by: UUID | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class CustomerBrief(BaseModel):
    id: UUID
    full_name: str
    phone_number: str | None = None

    model_config = {"from_attributes": True}


class SaleOut(BaseModel):
    id: UUID
    transaction_number: str
    sale_date: date
    currency_code: str
    subtotal: Decimal
    discount_amount: Decimal
    total_amount: Decimal
    amount_paid: Decimal
    balance: Decimal
    payment_status: str
    delivery_status: str | None = None
    status: str
    notes: str | None = None
    customer: CustomerBrief | None = None
    created_by: UUID | None = None
    created_at: datetime
    updated_at: datetime
    voided_at: datetime | None = None
    void_reason: str | None = None

    model_config = {"from_attributes": True}


class SaleDetailOut(SaleOut):
    items: list[SaleItemOut] = []
    payments: list[PaymentOut] = []
    delivery: DeliveryOut | None = None
    status_history: list[SaleStatusHistoryOut] = []


class VoidSaleIn(BaseModel):
    reason: str = Field(min_length=3, max_length=1000)


class ReceiptItem(BaseModel):
    name: str
    sku: str | None = None
    quantity: Decimal
    unit: str
    unit_price: Decimal
    discount_amount: Decimal
    line_total: Decimal


class ReceiptOut(BaseModel):
    business: dict[str, Any]
    transaction_number: str
    sale_date: date
    created_at: datetime
    currency_code: str
    customer: dict[str, Any] | None = None
    items: list[ReceiptItem]
    subtotal: Decimal
    discount_amount: Decimal
    total_amount: Decimal
    amount_paid: Decimal
    balance: Decimal
    payment_status: str
    payments: list[dict[str, Any]]
    delivery_status: str | None = None
    delivery_address: str | None = None
    notes: str | None = None
    receipt_footer: str | None = None
    receipt_show_logo: bool = True
    status: str
