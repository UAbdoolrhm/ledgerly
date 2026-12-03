"""Sales endpoints (PRD §7.7) including receipts."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context, require_roles
from app.core.errors import ValidationError
from app.repositories import sales as sales_repo
from app.schemas.sale import (
    SaleCreateIn,
    SaleDetailOut,
    VoidSaleIn,
)
from app.services import sale as sale_service
from app.utils.pagination import clamp_limit, paginate

router = APIRouter(prefix="/sales", tags=["sales"])
RequireStaff = require_roles("staff", "admin", "owner")

SORT_FIELDS = {"sale_date", "total_amount", "created_at", "transaction_number"}


@router.get("")
def list_sales(
    q: str | None = Query(default=None, max_length=200),
    status: str | None = Query(default=None),
    payment_status: str | None = Query(default=None),
    delivery_status: str | None = Query(default=None),
    date_from: str | None = Query(default=None, description="YYYY-MM-DD"),
    date_to: str | None = Query(default=None, description="YYYY-MM-DD"),
    customer_id: UUID | None = Query(default=None),
    sort_by: str = Query(default="sale_date"),
    sort_dir: str = Query(default="desc"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    from datetime import date as _date

    if status and status not in {"draft", "completed", "voided"}:
        raise ValidationError("status must be draft, completed or voided.")
    if payment_status and payment_status not in {"unpaid", "partially_paid", "paid"}:
        raise ValidationError("payment_status must be unpaid, partially_paid or paid.")
    try:
        df = _date.fromisoformat(date_from) if date_from else None
        dt = _date.fromisoformat(date_to) if date_to else None
    except ValueError:
        raise ValidationError(
            "Dates must be YYYY-MM-DD.", code="invalid_date"
        ) from None

    stmt = sales_repo.sales_stmt(
        db,
        ctx.business_id,
        status=status,
        payment_status=payment_status,
        delivery_status=delivery_status,
        date_from=df,
        date_to=dt,
        customer_id=customer_id,
        q=q,
    )
    stmt = _sort(stmt, sort_by, sort_dir)
    rows, total = paginate(db, stmt, clamp_limit(limit), offset)
    items = [sale_service.serialize_sale(db, ctx, sale) for sale in rows]
    return {"items": items, "limit": clamp_limit(limit), "offset": offset, "total": total}


def _sort(stmt, sort_by: str, sort_dir: str):
    field = sort_by if sort_by in SORT_FIELDS else "sale_date"
    column = getattr(sales_repo.Sale, field)
    return stmt.order_by(column.desc() if sort_dir.lower() != "asc" else column.asc())


@router.post("", response_model=SaleDetailOut, status_code=201)
def create_sale(
    data: SaleCreateIn,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    sale, _duplicate = sale_service.create_sale(
        db, ctx, data, idempotency_key=idempotency_key, ip=client_ip(request)
    )
    return sale_service.serialize_sale(db, ctx, sale, include_children=True)


@router.get("/{sale_id}", response_model=SaleDetailOut)
def get_sale(
    sale_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    sale = sale_service.get_sale_or_404(db, ctx, sale_id)
    return sale_service.serialize_sale(db, ctx, sale, include_children=True)


@router.patch("/{sale_id}", response_model=SaleDetailOut)
def patch_sale(
    sale_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
    data: dict[str, Any] | None = None,
) -> Any:
    from pydantic import BaseModel, Field

    class _Patch(BaseModel):
        notes: str | None = Field(default=None, max_length=5000)
        customer_id: UUID | None = None
        discount_amount: Any = None

        model_config = {"extra": "forbid"}

    payload = _Patch.model_validate(data or {})
    changes = payload.model_dump(exclude_unset=True)
    if "discount_amount" in changes and changes["discount_amount"] is not None:
        from app.utils.money import money

        changes["discount_amount"] = money(changes["discount_amount"])
    if "customer_id" in changes and changes["customer_id"] is None:
        changes["customer_id"] = None
    sale = sale_service.update_sale(db, ctx, sale_id, changes, ip=client_ip(request))
    return sale_service.serialize_sale(db, ctx, sale, include_children=True)


@router.post("/{sale_id}/complete", response_model=SaleDetailOut)
def complete_sale(
    sale_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    sale = sale_service.complete_sale(db, ctx, sale_id, ip=client_ip(request))
    return sale_service.serialize_sale(db, ctx, sale, include_children=True)


@router.post("/{sale_id}/void", response_model=SaleDetailOut)
def void_sale(
    sale_id: UUID,
    data: VoidSaleIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(require_roles("admin", "owner")),
) -> Any:
    sale = sale_service.void_sale(
        db, ctx, sale_id, data.reason, ip=client_ip(request)
    )
    return sale_service.serialize_sale(db, ctx, sale, include_children=True)


@router.get("/{sale_id}/receipt")
def sale_receipt(
    sale_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    return sale_service.build_receipt(db, ctx, sale_id)
