"""Auth request/response schemas."""

from __future__ import annotations

import re
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.utils.phone import OptionalPhone

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)

    @field_validator("full_name")
    @classmethod
    def _name_not_blank(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("full_name must be at least 2 characters")
        return v



class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=20, max_length=4096)
    new_password: str = Field(min_length=8, max_length=128)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateIn(BaseModel):
    """Partial profile update; omitted fields are left untouched."""

    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    phone_number: OptionalPhone = None  # normalized to E.164 (PRD §5.7)

    @field_validator("full_name")
    @classmethod
    def _name_not_blank(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        if len(v) < 2:
            raise ValueError("full_name must be at least 2 characters")
        return v



class UserOut(BaseModel):
    id: UUID
    full_name: str
    email: str | None = None
    phone_number: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthOut(BaseModel):
    user: UserOut
    message: str = "ok"


class CsrfOut(BaseModel):
    csrf_token: str
