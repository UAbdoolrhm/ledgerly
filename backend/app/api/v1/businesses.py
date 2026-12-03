"""Business, settings and member endpoints (PRD §7.4)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.v1.helpers import (
    client_ip,
    set_active_business_cookie,
)
from app.core.database import get_db
from app.core.dependencies import (
    BusinessContext,
    get_business_context,
    get_current_user,
)
from app.core.errors import ForbiddenError, NotFoundError
from app.models import User
from app.repositories import businesses as biz_repo
from app.schemas.business import (
    BusinessCreateIn,
    BusinessOut,
    BusinessUpdateIn,
    InvitationIn,
    SettingsOut,
    SettingsUpdateIn,
)
from app.services import business as business_service

router = APIRouter(prefix="/businesses", tags=["businesses"])


@router.post("", response_model=BusinessOut, status_code=201)
def create_business(
    data: BusinessCreateIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> Any:
    business = business_service.create_business(db, user, data)
    set_active_business_cookie(response, str(business.id))
    return business


@router.get("")
def list_businesses(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    rows = business_service.list_businesses(db, user.id)
    return {
        "items": [
            {
                "id": str(business.id),
                "name": business.name,
                "business_type": business.business_type,
                "currency_code": business.currency_code,
                "timezone": business.timezone,
                "role": membership.role,
                "status": membership.status,
            }
            for membership, business in rows
        ]
    }


@router.get("/current", response_model=BusinessOut)
def current_business(ctx: BusinessContext = Depends(get_business_context)) -> Any:
    return ctx.business


@router.patch("/current", response_model=BusinessOut)
def patch_current_business(
    data: BusinessUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return business_service.update_business(db, ctx, data, ip=client_ip(request))


@router.get("/current/settings", response_model=SettingsOut)
def get_settings(
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return business_service.get_settings(db, ctx)


@router.patch("/current/settings", response_model=SettingsOut)
def patch_settings(
    data: SettingsUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return business_service.update_settings(db, ctx, data, ip=client_ip(request))


@router.get("/current/members")
def list_members(
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    rows = business_service.list_members(db, ctx)
    items: list[dict[str, Any]] = []
    for membership, user in rows:
        items.append(
            {
                "id": str(membership.id),
                "user_id": str(membership.user_id),
                "full_name": user.full_name,
                "email": user.email,
                "phone_number": user.phone_number,
                "role": membership.role,
                "status": membership.status,
                "created_at": membership.created_at,
            }
        )
    return {"items": items}


@router.post("/current/invitations", status_code=201)
def invite_member(
    data: InvitationIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    membership = business_service.invite_member(db, ctx, data, ip=client_ip(request))
    return {
        "id": str(membership.id),
        "user_id": str(membership.user_id),
        "role": membership.role,
        "status": membership.status,
        "message": "Member added.",
    }


@router.post("/{business_id}/activate")
def activate_business(
    business_id: str,
    response: Response,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Switch active business — membership is always re-verified."""
    import uuid as _uuid

    try:
        target = _uuid.UUID(business_id)
    except ValueError:
        raise NotFoundError("Business not found.") from None
    membership = biz_repo.get_membership(db, target, user.id)
    if membership is None or membership.status != "active":
        raise ForbiddenError(
            "You are not a member of the requested business.", code="not_a_member"
        )
    business = biz_repo.get_business(db, target)
    if business is None or not business.is_active:
        raise NotFoundError("Business not found.")
    set_active_business_cookie(response, str(business.id))
    return {"business": BusinessOut.model_validate(business), "role": membership.role}
