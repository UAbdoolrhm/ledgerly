"""Business, settings and membership services."""

from __future__ import annotations

import re
import uuid
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from app.models import Business, BusinessMembership, BusinessSetting, User
from app.repositories import businesses as biz_repo
from app.schemas.business import (
    BusinessCreateIn,
    BusinessUpdateIn,
    InvitationIn,
    SettingsUpdateIn,
)
from app.services.audit import record_audit


def _slugify(name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return base[:180] or "business"


def _validate_timezone(tz_name: str) -> str:
    try:
        ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, ValueError) as err:
        raise ValidationError(
            f"Unknown timezone: {tz_name}", code="invalid_timezone"
        ) from err
    return tz_name


def create_business(db: Session, user: User, data: BusinessCreateIn) -> Business:
    _validate_timezone(data.timezone)
    business = Business(
        name=data.name.strip(),
        slug=_slugify(data.name),
        business_type=data.business_type.strip(),
        owner_user_id=user.id,
        phone_number=data.phone_number,
        email=str(data.email) if data.email else None,
        address=data.address,
        currency_code=data.currency_code,
        timezone=data.timezone,
        is_active=True,
    )
    db.add(business)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        # Slug collision: retry once with a random suffix.
        business.slug = f"{_slugify(data.name)}-{uuid.uuid4().hex[:6]}"
        db.add(business)
        db.flush()

    db.add(
        BusinessMembership(
            business_id=business.id,
            user_id=user.id,
            role="owner",
            status="active",
        )
    )
    db.add(
        BusinessSetting(
            business_id=business.id,
            receipt_footer=None,
            receipt_show_logo=True,
            low_stock_alert_enabled=False,
            notification_preferences={},
        )
    )
    db.flush()
    record_audit(
        db,
        business_id=business.id,
        actor_user_id=user.id,
        action="business.created",
        entity_type="business",
        entity_id=business.id,
        after={"name": business.name, "business_type": business.business_type},
    )
    db.commit()
    db.refresh(business)
    return business


def list_businesses(db: Session, user_id: uuid.UUID) -> list[tuple[BusinessMembership, Business]]:
    return biz_repo.list_memberships_with_business(db, user_id)


def update_business(
    db: Session, ctx: BusinessContext, data: BusinessUpdateIn, ip: str | None = None
) -> Business:
    ctx.require_role("admin", "owner")
    business = ctx.business
    before = {"name": business.name, "business_type": business.business_type}
    changes = data.model_dump(exclude_unset=True)
    if "timezone" in changes:
        _validate_timezone(changes["timezone"])
    if "email" in changes and changes["email"] is not None:
        changes["email"] = str(changes["email"]).lower()
    for key, value in changes.items():
        setattr(business, key, value)
    db.add(business)
    record_audit(
        db,
        business_id=business.id,
        actor_user_id=ctx.user_id,
        action="business.updated",
        entity_type="business",
        entity_id=business.id,
        before=before,
        after={k: changes[k] for k in changes},
        ip_address=ip,
    )
    db.commit()
    db.refresh(business)
    return business


def get_settings(db: Session, ctx: BusinessContext) -> BusinessSetting:
    settings_row = biz_repo.get_settings(db, ctx.business_id)
    if settings_row is None:  # pragma: no cover - created with the business
        settings_row = BusinessSetting(business_id=ctx.business_id, notification_preferences={})
        db.add(settings_row)
        db.commit()
        db.refresh(settings_row)
    return settings_row


def update_settings(
    db: Session, ctx: BusinessContext, data: SettingsUpdateIn, ip: str | None = None
) -> BusinessSetting:
    ctx.require_role("admin", "owner")
    row = get_settings(db, ctx)
    changes = data.model_dump(exclude_unset=True)
    before = {k: getattr(row, k) for k in changes}
    for key, value in changes.items():
        setattr(row, key, value)
    db.add(row)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="business_settings.updated",
        entity_type="business_settings",
        entity_id=row.id,
        before=before,
        after=changes,
        ip_address=ip,
    )
    db.commit()
    db.refresh(row)
    return row


def list_members(db: Session, ctx: BusinessContext):
    ctx.require_role("admin", "owner")
    return biz_repo.list_members(db, ctx.business_id)


def invite_member(
    db: Session, ctx: BusinessContext, data: InvitationIn, ip: str | None = None
) -> BusinessMembership:
    """MVP invitation: adds an *existing registered user* by email.

    (PRD §7.4 marks invitations as "when enabled"; out-of-band email invites
    are a documented non-goal for the MVP.)
    """
    ctx.require_role("admin", "owner")
    user = db.execute(
        select(User).where(User.email == str(data.email).lower(), User.deleted_at.is_(None))
    ).scalar_one_or_none()
    if user is None:
        raise NotFoundError(
            "No registered account with that email. Ask them to register first.",
            code="user_not_found",
        )
    existing = biz_repo.get_membership(db, ctx.business_id, user.id)
    if existing is not None:
        raise ConflictError("That user is already a member.", code="already_member")
    if data.role == "owner" and ctx.role != "owner":  # pragma: no cover - schema blocks owner
        raise ForbiddenError("Only the owner can transfer ownership.")
    membership = BusinessMembership(
        business_id=ctx.business_id,
        user_id=user.id,
        role=data.role,
        status="active",
        invited_by=ctx.user_id,
    )
    db.add(membership)
    db.flush()
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="member.invited",
        entity_type="business_membership",
        entity_id=membership.id,
        after={"email": str(data.email).lower(), "role": data.role},
        ip_address=ip,
    )
    db.commit()
    db.refresh(membership)
    return membership
