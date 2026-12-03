"""Delivery service: status transitions with history and audit."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ConflictError, NotFoundError, ValidationError
from app.models import Delivery, DeliveryStatusHistory
from app.models.base import utcnow
from app.repositories import sales as sales_repo
from app.schemas.delivery import DELIVERY_TRANSITIONS, DeliveryStatusIn, DeliveryUpdateIn
from app.services.audit import record_audit


def _delivery_or_404(
    db: Session, business_id: uuid.UUID, delivery_id: uuid.UUID
) -> Delivery:
    delivery = sales_repo.get_delivery(db, business_id, delivery_id)
    if delivery is None:
        raise NotFoundError("Delivery not found.")
    return delivery


def get_delivery_by_sale(
    db: Session, ctx: BusinessContext, sale_id: uuid.UUID
) -> Delivery:
    delivery = sales_repo.get_delivery_for_sale(db, ctx.business_id, sale_id)
    if delivery is None:
        raise NotFoundError("Delivery not found for this sale.")
    return delivery


def update_delivery(
    db: Session,
    ctx: BusinessContext,
    delivery_id: uuid.UUID,
    data: DeliveryUpdateIn,
    ip: str | None = None,
) -> Delivery:
    ctx.require_role("staff", "admin", "owner")
    delivery = _delivery_or_404(db, ctx.business_id, delivery_id)
    changes = data.model_dump(exclude_unset=True)
    if delivery.status == "not_required" and "address_snapshot" in changes:
        # address present means the order now needs delivery; move to pending
        changes_status = bool(changes["address_snapshot"])
    else:
        changes_status = False
    before = {k: str(getattr(delivery, k)) for k in changes}
    for key, value in changes.items():
        setattr(delivery, key, value)
    if changes_status:
        previous = delivery.status
        delivery.status = "pending"
        db.add(
            DeliveryStatusHistory(
                business_id=ctx.business_id,
                delivery_id=delivery.id,
                previous_status=previous,
                new_status="pending",
                notes="Delivery address added",
                changed_by=ctx.user_id,
            )
        )
    db.add(delivery)
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="delivery.updated",
        entity_type="delivery",
        entity_id=delivery.id,
        before=before,
        after={k: str(v) for k, v in changes.items()},
        ip_address=ip,
    )
    db.commit()
    db.refresh(delivery)
    return delivery


def change_status(
    db: Session,
    ctx: BusinessContext,
    delivery_id: uuid.UUID,
    data: DeliveryStatusIn,
    ip: str | None = None,
) -> Delivery:
    ctx.require_role("staff", "admin", "owner")
    delivery = _delivery_or_404(db, ctx.business_id, delivery_id)
    previous = delivery.status
    new_status = data.status
    if new_status == previous:
        raise ConflictError(
            f"Delivery is already {new_status}.", code="no_status_change"
        )
    allowed = DELIVERY_TRANSITIONS.get(previous, set())
    if new_status not in allowed:
        raise ValidationError(
            f"Cannot change delivery status from '{previous}' to '{new_status}'.",
            code="invalid_transition",
            details={"from": previous, "to": new_status, "allowed": sorted(allowed)},
        )
    delivery.status = new_status
    if new_status == "delivered":
        delivery.delivered_at = utcnow()
    db.add(delivery)
    db.add(
        DeliveryStatusHistory(
            business_id=ctx.business_id,
            delivery_id=delivery.id,
            previous_status=previous,
            new_status=new_status,
            notes=data.notes,
            changed_by=ctx.user_id,
        )
    )
    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action="delivery.status_changed",
        entity_type="delivery",
        entity_id=delivery.id,
        before={"status": previous},
        after={"status": new_status},
        reason=data.notes,
        ip_address=ip,
    )
    db.commit()
    db.refresh(delivery)
    return delivery


def list_history(db: Session, ctx: BusinessContext, delivery_id: uuid.UUID):
    _delivery_or_404(db, ctx.business_id, delivery_id)
    stmt = (
        select(DeliveryStatusHistory)
        .where(
            DeliveryStatusHistory.business_id == ctx.business_id,
            DeliveryStatusHistory.delivery_id == delivery_id,
        )
        .order_by(DeliveryStatusHistory.created_at.asc())
    )
    return list(db.execute(stmt).scalars().all())
