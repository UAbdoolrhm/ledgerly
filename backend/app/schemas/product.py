"""Product and category schemas."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.utils.money import money

UNITS = {
    "piece", "yard", "metre", "meter", "kilogram", "kg", "bag", "carton",
    "litre", "liter", "dozen", "custom",
}


class CategoryCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name must not be blank")
        return v


class CategoryUpdateIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("name must not be blank")
        return v


class CategoryOut(BaseModel):
    id: UUID
    name: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ProductCreateIn(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    category_id: UUID | None = None
    description: str | None = Field(default=None, max_length=5000)
    sku: str | None = Field(default=None, max_length=100)
    selling_price: Decimal = Field(ge=0, le=Decimal("99999999999999"))
    cost_price: Decimal | None = Field(default=None, ge=0)
    unit: str = Field(default="piece", max_length=40)
    stock_quantity: Decimal | None = Field(default=None, ge=0)
    track_inventory: bool = False
    image_url: str | None = Field(default=None, max_length=1000)

    @field_validator("selling_price", "cost_price", "stock_quantity", mode="before")
    @classmethod
    def _money(cls, v):
        if v is None:
            return v
        return money(v)

    @field_validator("name", "sku", "unit")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v


class ProductUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=180)
    category_id: UUID | None = None
    description: str | None = Field(default=None, max_length=5000)
    sku: str | None = Field(default=None, max_length=100)
    selling_price: Decimal | None = Field(default=None, ge=0)
    cost_price: Decimal | None = Field(default=None, ge=0)
    unit: str | None = Field(default=None, max_length=40)
    stock_quantity: Decimal | None = Field(default=None, ge=0)
    track_inventory: bool | None = None
    image_url: str | None = Field(default=None, max_length=1000)
    is_active: bool | None = None

    @field_validator("selling_price", "cost_price", "stock_quantity", mode="before")
    @classmethod
    def _money(cls, v):
        if v is None:
            return v
        return money(v)


class ProductOut(BaseModel):
    id: UUID
    category_id: UUID | None = None
    name: str
    description: str | None = None
    sku: str | None = None
    selling_price: Decimal
    cost_price: Decimal | None = None
    unit: str
    stock_quantity: Decimal | None = None
    track_inventory: bool
    image_url: str | None = None
    is_active: bool
    archived_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
