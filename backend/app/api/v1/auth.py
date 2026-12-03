"""Authentication endpoints (PRD §7.3).

Sessions are httpOnly JWT cookies + CSRF double-submit; nothing long-lived
is ever written to localStorage by the backend.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.helpers import (
    clear_session_cookie,
    csrf_token_from_request,
    set_session_cookie,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.errors import UnauthorizedError
from app.core.security import create_session_token, decode_session_token
from app.models import Business, BusinessMembership, User
from app.schemas.auth import (
    AuthOut,
    ChangePasswordIn,
    ForgotPasswordIn,
    LoginIn,
    ProfileUpdateIn,
    RegisterIn,
    ResetPasswordIn,
    UserOut,
)
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthOut, status_code=201)
def register(
    data: RegisterIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = auth_service.register(db, data)
    token = create_session_token(user.id)
    set_session_cookie(response, token)
    return {"user": UserOut.model_validate(user), "message": "Account created."}


@router.post("/login", response_model=AuthOut)
def login(
    data: LoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = auth_service.authenticate(db, data)
    token = create_session_token(user.id)
    set_session_cookie(response, token)
    return {"user": UserOut.model_validate(user), "message": "Signed in."}


@router.post("/logout")
def logout(response: Response) -> dict[str, str]:
    clear_session_cookie(response)
    return {"message": "Signed out."}


@router.post("/refresh")
def refresh(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Rotate the session cookie (sliding expiry) if it is still valid."""
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise UnauthorizedError("Authentication required.")
    user_id = decode_session_token(token)
    user = db.get(User, user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        raise UnauthorizedError("Authentication required.")
    set_session_cookie(response, create_session_token(user.id))
    return {"user": UserOut.model_validate(user), "message": "Session refreshed."}


@router.post("/forgot-password")
def forgot_password(
    data: ForgotPasswordIn,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    token = auth_service.request_password_reset(db, data)
    out: dict[str, Any] = {
        "message": "If that email is registered, a reset link has been sent."
    }
    # Development/test convenience only: production never returns the token.
    if token and settings.environment != "production":
        out["dev_reset_token"] = token
    return out


@router.post("/reset-password")
def reset_password(
    data: ResetPasswordIn,
    response: Response,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    user = auth_service.reset_password(db, data)
    set_session_cookie(response, create_session_token(user.id))
    return {"message": "Password updated."}


@router.get("/csrf")
def csrf(request: Request, response: Response) -> dict[str, str]:
    """Returns (and sets) the CSRF token for the double-submit pattern."""
    token = csrf_token_from_request(request)
    if not token:
        from app.core.security import new_csrf_token

        token = new_csrf_token()
        response.set_cookie(
            settings.csrf_cookie_name,
            token,
            httponly=False,
            secure=settings.cookie_secure,
            samesite=settings.cookie_samesite,
            max_age=60 * 60 * 24 * 7,
            path="/",
        )
    return {"csrf_token": token}


@router.get("/me")
def me(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    memberships = db.execute(
        select(BusinessMembership, Business)
        .join(Business, Business.id == BusinessMembership.business_id)
        .where(BusinessMembership.user_id == user.id, Business.is_active.is_(True))
        .order_by(BusinessMembership.created_at.asc())
    ).all()
    return {
        "user": UserOut.model_validate(user),
        "businesses": [
            {
                "id": str(business.id),
                "name": business.name,
                "role": membership.role,
                "currency_code": business.currency_code,
                "timezone": business.timezone,
            }
            for membership, business in memberships
        ],
    }


@router.post("/change-password")
def change_password(
    data: ChangePasswordIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    auth_service.change_password(db, user, data)
    return {"message": "Password updated."}


@router.patch("/profile", response_model=UserOut)
def update_profile(
    data: ProfileUpdateIn,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> UserOut:
    updated = auth_service.update_profile(db, user, data)
    return UserOut.model_validate(updated)
