"""Authentication service: register, login, password reset."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, UnauthorizedError, ValidationError
from app.core.security import (
    create_reset_token,
    decode_reset_token,
    hash_password,
    verify_password,
)
from app.models import User
from app.repositories import users as users_repo
from app.schemas.auth import (
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    ProfileUpdateIn,
    RegisterIn,
    ResetPasswordIn,
)


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def register(db: Session, data: RegisterIn) -> User:
    email = _normalize_email(data.email)
    existing = db.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            "An account with this email already exists.", code="email_taken"
        )
    user = users_repo.create(
        db,
        full_name=data.full_name.strip(),
        email=email,
        phone_number=data.phone_number,
        password_hash=hash_password(data.password),
        is_active=True,
    )
    db.commit()
    db.refresh(user)
    return user


def authenticate(db: Session, data: LoginIn) -> User:
    email = _normalize_email(data.email)
    user = db.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    ).scalar_one_or_none()
    if user is None or not user.is_active:
        # Same message for unknown account and bad password (no user enum).
        raise UnauthorizedError("Invalid email or password.", code="invalid_credentials")
    if not verify_password(user.password_hash, data.password):
        raise UnauthorizedError("Invalid email or password.", code="invalid_credentials")
    return user


def request_password_reset(db: Session, data: ForgotPasswordIn) -> str | None:
    """Returns a reset token when the account exists, else None.

    The response is identical either way to avoid account enumeration.
    The token is a short-lived signed JWT (no extra table required).
    """
    email = _normalize_email(data.email)
    user = db.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    ).scalar_one_or_none()
    if user is None:
        return None
    return create_reset_token(user.id)


def reset_password(db: Session, data: ResetPasswordIn) -> User:
    try:
        user_id = decode_reset_token(data.token)
    except UnauthorizedError as err:
        raise UnauthorizedError(
            "Reset link is invalid or has expired.", code="invalid_reset_token"
        ) from err
    user = users_repo.get_by_id(db, user_id)
    if user is None or user.deleted_at is not None or not user.is_active:
        raise UnauthorizedError(
            "Reset link is invalid or has expired.", code="invalid_reset_token"
        )
    if verify_password(user.password_hash, data.new_password):
        raise ValidationError(
            "New password must differ from the current password.",
            code="password_unchanged",
        )
    user.password_hash = hash_password(data.new_password)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def change_password(db: Session, user: User, data: ChangePasswordIn) -> None:
    """Signed-in user changes their own password (PRD §4.6 settings)."""
    if not verify_password(user.password_hash, data.current_password):
        raise ValidationError("Current password is incorrect.", code="wrong_password")
    if verify_password(user.password_hash, data.new_password):
        raise ValidationError(
            "New password must differ from the current password.",
            code="password_unchanged",
        )
    user.password_hash = hash_password(data.new_password)
    db.add(user)
    db.commit()
    db.refresh(user)


def update_profile(db: Session, user: User, data: ProfileUpdateIn) -> User:
    """Update the signed-in user's display name and/or phone number."""
    if data.full_name is not None:
        user.full_name = data.full_name.strip()
    if data.phone_number is not None:
        user.phone_number = data.phone_number
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
