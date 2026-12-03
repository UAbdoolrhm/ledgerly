"""Business / membership / settings repository (tenant-scoped)."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Business, BusinessMembership, BusinessSetting, User


def list_memberships_with_business(
    db: Session, user_id: uuid.UUID
) -> list[tuple[BusinessMembership, Business]]:
    stmt = (
        select(BusinessMembership, Business)
        .join(Business, Business.id == BusinessMembership.business_id)
        .where(BusinessMembership.user_id == user_id, Business.is_active.is_(True))
        .order_by(BusinessMembership.created_at.asc())
    )
    return list(db.execute(stmt).all())


def get_membership(
    db: Session, business_id: uuid.UUID, user_id: uuid.UUID
) -> BusinessMembership | None:
    stmt = select(BusinessMembership).where(
        BusinessMembership.business_id == business_id,
        BusinessMembership.user_id == user_id,
    )
    return db.execute(stmt).scalar_one_or_none()


def get_membership_for_update(
    db: Session, business_id: uuid.UUID, user_id: uuid.UUID
) -> BusinessMembership | None:
    stmt = (
        select(BusinessMembership)
        .where(
            BusinessMembership.business_id == business_id,
            BusinessMembership.user_id == user_id,
        )
        .with_for_update()
    )
    return db.execute(stmt).scalar_one_or_none()


def lock_business(db: Session, business_id: uuid.UUID) -> Business | None:
    """Serialise per-business counters (transaction numbers) on PostgreSQL."""
    stmt = select(Business).where(Business.id == business_id).with_for_update()
    return db.execute(stmt).scalar_one_or_none()


def get_business(db: Session, business_id: uuid.UUID) -> Business | None:
    return db.get(Business, business_id)


def list_members(db: Session, business_id: uuid.UUID) -> list[tuple[BusinessMembership, User]]:
    stmt = (
        select(BusinessMembership, User)
        .join(User, User.id == BusinessMembership.user_id)
        .where(BusinessMembership.business_id == business_id)
        .order_by(BusinessMembership.created_at.asc())
    )
    return list(db.execute(stmt).all())


def get_settings(db: Session, business_id: uuid.UUID) -> BusinessSetting | None:
    stmt = select(BusinessSetting).where(BusinessSetting.business_id == business_id)
    return db.execute(stmt).scalar_one_or_none()
