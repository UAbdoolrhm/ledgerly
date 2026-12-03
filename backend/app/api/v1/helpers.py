"""Shared helpers for route handlers (cookies, client IP)."""

from __future__ import annotations

from fastapi import Request, Response

from app.core.config import settings


def set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        settings.session_cookie_name,
        token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=settings.access_token_expire_minutes * 60,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(settings.session_cookie_name, path="/")


def set_active_business_cookie(response: Response, business_id: str) -> None:
    response.set_cookie(
        settings.active_business_cookie_name,
        business_id,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        max_age=60 * 60 * 24 * 365,
        path="/",
    )


def client_ip(request: Request) -> str | None:
    if request.client:
        return request.client.host
    return None


def csrf_token_from_request(request: Request) -> str | None:
    return request.cookies.get(settings.csrf_cookie_name)
