"""Authentication and multi-tenant authorisation dependencies.

Every tenant-scoped request resolves its business through the authenticated
user's *active membership* — a client-supplied business id is only ever used
as a hint and is always verified against the membership table.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import decode_session_token
from app.models import Business, BusinessMembership, User

ROLE_ORDER = {"viewer": 1, "staff": 2, "admin": 3, "owner": 4}


@dataclass
class BusinessContext:
    """Resolved, authorised active-business context for a request."""

    user: User
    business: Business
    membership: BusinessMembership

    @property
    def business_id(self) -> uuid.UUID:
        return self.business.id

    @property
    def role(self) -> str:
        return self.membership.role

    @property
    def user_id(self) -> uuid.UUID:
        return self.user.id

    def has_role(self, *roles: str) -> bool:
        return self.role in roles

    def require_role(self, *roles: str) -> None:
        if self.role not in roles:
            raise ForbiddenError(
                f"Your role ({self.role}) is not permitted to perform this action.",
                details={"required_roles": list(roles)},
            )


def get_current_user(
    request: Request,
    db: Session = Depends(get_db),
) -> User:
    token = request.cookies.get(settings.session_cookie_name)
    if not token:
        raise UnauthorizedError("Authentication required.")
    user_id = decode_session_token(token)
    user = db.get(User, user_id)
    if user is None or not user.is_active or user.deleted_at is not None:
        raise UnauthorizedError("Authentication required.")
    return user


def _active_membership(
    db: Session, user_id: uuid.UUID, hint_business_id: uuid.UUID | None
) -> tuple[Business, BusinessMembership]:
    """Resolve the active business from hint cookie/header, then fallback."""
    stmt = (
        select(BusinessMembership, Business)
        .join(Business, Business.id == BusinessMembership.business_id)
        .where(
            BusinessMembership.user_id == user_id,
            BusinessMembership.status == "active",
            Business.is_active.is_(True),
        )
        .order_by(BusinessMembership.created_at.asc())
    )
    rows = db.execute(stmt).all()
    if hint_business_id is not None:
        for membership, business in rows:
            if membership.business_id == hint_business_id:
                return business, membership
        raise ForbiddenError(
            "You are not a member of the requested business.", code="not_a_member"
        )
    if not rows:
        raise NotFoundError(
            "You do not belong to any business yet. Create one first.",
            code="no_business",
        )
    membership, business = rows[0]
    return business, membership


def get_business_context(
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    x_business_id: uuid.UUID | None = Header(
        default=None,
        alias="X-Business-Id",
        description="Active business hint; always verified against membership.",
    ),
) -> BusinessContext:
    hint: uuid.UUID | None = x_business_id
    if hint is None:
        cookie_hint = request.cookies.get(settings.active_business_cookie_name)
        if cookie_hint:
            try:
                hint = uuid.UUID(cookie_hint)
            except ValueError:
                hint = None
    business, membership = _active_membership(db, user.id, hint)
    return BusinessContext(user=user, business=business, membership=membership)


def require_roles(*roles: str) -> Callable[..., BusinessContext]:
    """Dependency factory enforcing an exact allow-list of roles."""

    def _dep(ctx: BusinessContext = Depends(get_business_context)) -> BusinessContext:
        ctx.require_role(*roles)
        return ctx

    return _dep


# Convenience role sets used across the API.
RequireViewer = require_roles("viewer", "staff", "admin", "owner")
RequireStaff = require_roles("staff", "admin", "owner")
RequireAdmin = require_roles("admin", "owner")
RequireOwner = require_roles("owner")
