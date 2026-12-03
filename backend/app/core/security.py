"""Password hashing, JWT session tokens and CSRF helpers.

Decisions (documented in docs/API.md):
- Password hashing: Argon2id via ``argon2-cffi`` (OWASP recommended).
- Session: short-lived JWT stored in an httpOnly cookie; a separate readable
  CSRF cookie uses the double-submit pattern for state-changing requests.
- Password reset: stateless signed JWT reset token (no extra table needed).
"""

from __future__ import annotations

import hmac
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import settings
from app.core.errors import UnauthorizedError

_hasher = PasswordHasher(time_cost=2, memory_cost=64 * 1024, parallelism=2)

ALGORITHM = "HS256"


# --- Passwords ---------------------------------------------------------------

def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError, Exception):
        return False


# --- Tokens ------------------------------------------------------------------

def _encode(payload: dict[str, Any], expires_delta: timedelta) -> str:
    body = dict(payload)
    now = datetime.now(UTC)
    body["iat"] = int(now.timestamp())
    body["exp"] = int((now + expires_delta).timestamp())
    return jwt.encode(body, settings.secret_key, algorithm=ALGORITHM)


def _decode(token: str, *, purpose: str) -> dict[str, Any]:
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except jwt.PyJWTError as err:
        raise UnauthorizedError("Session is invalid or has expired.") from err
    if payload.get("purpose") != purpose:
        raise UnauthorizedError("Session is invalid or has expired.")
    return payload


def create_session_token(user_id: uuid.UUID) -> str:
    return _encode(
        {"sub": str(user_id), "purpose": "session", "jti": secrets.token_hex(8)},
        timedelta(minutes=settings.access_token_expire_minutes),
    )


def decode_session_token(token: str) -> uuid.UUID:
    payload = _decode(token, purpose="session")
    try:
        return uuid.UUID(payload["sub"])
    except (KeyError, ValueError):
        raise UnauthorizedError("Session is invalid or has expired.") from None


def create_reset_token(user_id: uuid.UUID) -> str:
    return _encode(
        {"sub": str(user_id), "purpose": "reset", "jti": secrets.token_hex(8)},
        timedelta(minutes=settings.reset_token_expire_minutes),
    )


def decode_reset_token(token: str) -> uuid.UUID:
    payload = _decode(token, purpose="reset")
    try:
        return uuid.UUID(payload["sub"])
    except (KeyError, ValueError):
        raise UnauthorizedError("Reset token is invalid or has expired.") from None


# --- CSRF --------------------------------------------------------------------

def new_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def csrf_token_valid(cookie_value: str | None, header_value: str | None) -> bool:
    if not cookie_value or not header_value:
        return False
    return hmac.compare_digest(cookie_value, header_value)


def token_fingerprint(token: str) -> str:
    """Irreversible identifier for token family revocation checks."""
    import hashlib

    return hashlib.sha256(token.encode()).hexdigest()[:16]
