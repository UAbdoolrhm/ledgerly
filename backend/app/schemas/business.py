"""Business, settings, membership and invitation schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.utils.phone import OptionalPhone

VALID_ROLES = {"owner", "admin", "staff", "viewer"}


class BusinessCreateIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    business_type: str = Field(min_length=2, max_length=100)
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
    email: EmailStr | None = None
    address: str | None = Field(default=None, max_length=2000)
    currency_code: str = Field(default="NGN", min_length=3, max_length=3)
    timezone: str = Field(default="Africa/Lagos", max_length=64)

    @field_validator("currency_code")
    @classmethod
    def _upper_currency(cls, v: str) -> str:
        return v.upper()


class BusinessUpdateIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=180)
    business_type: str | None = Field(default=None, min_length=2, max_length=100)
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)
    email: EmailStr | None = None
    address: str | None = Field(default=None, max_length=2000)
    logo_url: str | None = Field(default=None, max_length=1000)
    currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    timezone: str | None = Field(default=None, max_length=64)

    @field_validator("currency_code")
    @classmethod
    def _upper_currency(cls, v: str | None) -> str | None:
        return v.upper() if v else v


class BusinessOut(BaseModel):
    id: UUID
    name: str
    business_type: str
    owner_user_id: UUID
    phone_number: str | None = None
    email: str | None = None
    address: str | None = None
    logo_url: str | None = None
    currency_code: str
    timezone: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SettingsOut(BaseModel):
    id: UUID
    business_id: UUID
    receipt_footer: str | None = None
    receipt_show_logo: bool
    default_payment_method: str | None = None
    low_stock_alert_enabled: bool
    notification_preferences: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SettingsUpdateIn(BaseModel):
    receipt_footer: str | None = Field(default=None, max_length=2000)
    receipt_show_logo: bool | None = None
    default_payment_method: str | None = Field(default=None, max_length=40)
    low_stock_alert_enabled: bool | None = None
    notification_preferences: dict[str, Any] | None = None


class MemberOut(BaseModel):
    id: UUID
    user_id: UUID
    full_name: str
    email: str | None = None
    phone_number: str | None = None
    role: str
    status: str
    created_at: datetime


class InvitationIn(BaseModel):
    email: EmailStr
    role: str = Field(default="staff")

    @field_validator("role")
    @classmethod
    def _role(cls, v: str) -> str:
        if v not in VALID_ROLES:
            raise ValueError(f"role must be one of {sorted(VALID_ROLES)}")
        if v == "owner":
            raise ValueError("ownership transfer is not supported")
        return v


class SwitchBusinessOut(BaseModel):
    business: BusinessOut
    role: str
