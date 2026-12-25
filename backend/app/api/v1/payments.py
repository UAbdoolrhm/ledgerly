"""Payment endpoints (PRD §7.8)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context, require_roles
from app.repositories import sales as sales_repo
from app.schemas.payment import PAYMENT_RECORD_STATUSES, PaymentCreateIn, VoidPaymentIn
from app.schemas.sale import PaymentOut
from app.services import payment as payment_service
from app.services.sale import payment_totals
from app.utils.pagination import clamp_limit, paginate

router = APIRouter(tags=["payments"])
RequireStaff = require_roles("staff", "admin", "owner")


@router.get("/payments")
def list_payments(
    sale_id: UUID | None = Query(default=None),
    status: str | None = Query(default=None),
    date_from: str | None = Query(default=None, description="YYYY-MM-DD"),
    date_to: str | None = Query(default=None, description="YYYY-MM-DD"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    from datetime import date as _date

    from app.utils.dates import day_bounds_utc

    stmt = select(sales_repo.Payment).where(
        sales_repo.Payment.business_id == ctx.business_id
    )
    if sale_id:
        stmt = stmt.where(sales_repo.Payment.sale_id == sale_id)
    if status:
        if status not in PAYMENT_RECORD_STATUSES:
            from app.core.errors import ValidationError

            raise ValidationError("status must be recorded or voided.")
        stmt = stmt.where(sales_repo.Payment.status == status)
    if date_from:
        try:
            start = day_bounds_utc(_date.fromisoformat(date_from), ctx.business.timezone)[0]
        except ValueError:
            from app.core.errors import ValidationError

            raise ValidationError(
                "Dates must be YYYY-MM-DD.", code="invalid_date"
            ) from None
        stmt = stmt.where(sales_repo.Payment.payment_date >= start)
    if date_to:
        try:
            end = day_bounds_utc(_date.fromisoformat(date_to), ctx.business.timezone)[1]
        except ValueError:
            from app.core.errors import ValidationError

            raise ValidationError(
                "Dates must be YYYY-MM-DD.", code="invalid_date"
            ) from None
        stmt = stmt.where(sales_repo.Payment.payment_date < end)
    stmt = stmt.order_by(sales_repo.Payment.payment_date.desc())
    rows, total = paginate(db, stmt, clamp_limit(limit), offset)
    return {
        "items": [PaymentOut.model_validate(p) for p in rows],
        "limit": clamp_limit(limit),
        "offset": offset,
        "total": total,
    }


@router.get("/sales/{sale_id}/payments")
def list_payments_for_sale(
    sale_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    payments = payment_service.list_payments_for_sale(db, ctx, sale_id)
    sale = sales_repo.get_sale(db, ctx.business_id, sale_id)
    assert sale is not None
    _, balance, pay_status = payment_totals(db, ctx, sale)
    return {
        "items": [PaymentOut.model_validate(p) for p in payments],
        "sale": {
            "id": str(sale.id),
            "transaction_number": sale.transaction_number,
            "total_amount": sale.total_amount,
            "amount_paid": sale.total_amount - balance,
            "balance": balance,
            "payment_status": pay_status,
        },
    }


@router.post("/sales/{sale_id}/payments", response_model=PaymentOut, status_code=201)
def record_payment(
    sale_id: UUID,
    data: PaymentCreateIn,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    payment, _duplicate = payment_service.record_payment(
        db, ctx, sale_id, data, idempotency_key=idempotency_key, ip=client_ip(request)
    )
    return payment


@router.post("/payments/{payment_id}/void", response_model=PaymentOut)
def void_payment(
    payment_id: UUID,
    data: VoidPaymentIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(require_roles("admin", "owner")),
) -> Any:
    return payment_service.void_payment(
        db, ctx, payment_id, data.reason, ip=client_ip(request)
    )
