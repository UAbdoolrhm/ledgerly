"""Delivery endpoints (PRD §7.9)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context, require_roles
from app.models import Delivery
from app.repositories import sales as sales_repo
from app.schemas.delivery import (
    DELIVERY_STATUSES,
    DeliveryStatusHistoryOut,
    DeliveryStatusIn,
    DeliveryUpdateIn,
)
from app.schemas.sale import DeliveryOut
from app.services import delivery as delivery_service
from app.utils.pagination import clamp_limit, paginate

router = APIRouter(prefix="/deliveries", tags=["deliveries"])
RequireStaff = require_roles("staff", "admin", "owner")


@router.get("")
def list_deliveries(
    status: str | None = Query(default=None),
    q: str | None = Query(default=None, max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    stmt = select(Delivery).where(Delivery.business_id == ctx.business_id)
    if status:
        if status not in DELIVERY_STATUSES:
            from app.core.errors import ValidationError

            raise ValidationError(
                f"status must be one of {sorted(DELIVERY_STATUSES)}"
            )
        stmt = stmt.where(Delivery.status == status)
    if q:
        needle = f"%{q.strip().lower()}%"
        from sqlalchemy import or_

        stmt = stmt.where(
            or_(
                Delivery.address_snapshot.ilike(needle),
                Delivery.recipient_name.ilike(needle),
                Delivery.recipient_phone.ilike(needle),
            )
        )
    stmt = stmt.order_by(Delivery.created_at.desc())
    rows, total = paginate(db, stmt, clamp_limit(limit), offset)
    return {
        "items": [DeliveryOut.model_validate(d) for d in rows],
        "limit": clamp_limit(limit),
        "offset": offset,
        "total": total,
    }


@router.get("/{delivery_id}", response_model=DeliveryOut)
def get_delivery(
    delivery_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    delivery = sales_repo.get_delivery(db, ctx.business_id, delivery_id)
    if delivery is None:
        from app.core.errors import NotFoundError

        raise NotFoundError("Delivery not found.")
    return delivery


@router.get("/{delivery_id}/history")
def delivery_history(
    delivery_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    rows = delivery_service.list_history(db, ctx, delivery_id)
    return {"items": [DeliveryStatusHistoryOut.model_validate(r) for r in rows]}


@router.patch("/{delivery_id}", response_model=DeliveryOut)
def patch_delivery(
    delivery_id: UUID,
    data: DeliveryUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return delivery_service.update_delivery(
        db, ctx, delivery_id, data, ip=client_ip(request)
    )


@router.post("/{delivery_id}/status", response_model=DeliveryOut)
def change_status(
    delivery_id: UUID,
    data: DeliveryStatusIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return delivery_service.change_status(
        db, ctx, delivery_id, data, ip=client_ip(request)
    )
