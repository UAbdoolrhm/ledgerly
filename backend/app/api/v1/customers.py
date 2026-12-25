"""Customer endpoints (PRD §7.5)."""

from __future__ import annotations

from datetime import date
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.api.v1.helpers import client_ip
from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context, require_roles
from app.repositories import customers as cust_repo
from app.schemas.customer import (
    CustomerActionIn,
    CustomerCreateIn,
    CustomerListItemOut,
    CustomerOut,
    CustomerSaleOut,
    CustomerStatementOut,
    CustomerSummaryOut,
    CustomerUpdateIn,
    ReminderOut,
)
from app.services import customer as customer_service
from app.services import statement as statement_service
from app.utils.pagination import clamp_limit, paginate

router = APIRouter(prefix="/customers", tags=["customers"])

RequireStaff = require_roles("staff", "admin", "owner")


@router.get("")
def list_customers(
    q: str | None = Query(default=None, max_length=200),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    stmt = cust_repo.search(
        db, ctx.business_id, q=q, include_archived=include_archived
    ).order_by(cust_repo.Customer.full_name.asc())
    rows, total = paginate(db, stmt, clamp_limit(limit), offset)
    totals = cust_repo.list_totals(db, ctx.business_id, [c.id for c in rows])
    items = [
        CustomerListItemOut.model_validate(
            {**CustomerOut.model_validate(c).model_dump(), **totals.get(c.id, {})}
        )
        for c in rows
    ]
    return {
        "items": items,
        "limit": clamp_limit(limit),
        "offset": offset,
        "total": total,
    }


@router.post("", response_model=CustomerOut, status_code=201)
def create_customer(
    data: CustomerCreateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return customer_service.create_customer(db, ctx, data, ip=client_ip(request))


@router.get("/{customer_id}", response_model=CustomerOut)
def get_customer(
    customer_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    customer = customer_service._customer_or_404(db, ctx.business_id, customer_id)
    return customer


@router.patch("/{customer_id}", response_model=CustomerOut)
def update_customer(
    customer_id: UUID,
    data: CustomerUpdateIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return customer_service.update_customer(
        db, ctx, customer_id, data, ip=client_ip(request)
    )


@router.delete("/{customer_id}", response_model=CustomerOut)
def archive_customer(
    customer_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    return customer_service.archive_customer(
        db, ctx, customer_id, ip=client_ip(request)
    )


@router.post("/{customer_id}", response_model=CustomerOut)
def restore_customer(
    customer_id: UUID,
    data: CustomerActionIn,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    """POST {"action": "restore"} — undo an archive (schema validates action)."""
    return customer_service.restore_customer(
        db, ctx, customer_id, ip=client_ip(request)
    )


@router.get("/{customer_id}/sales")
def customer_sales(
    customer_id: UUID,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> dict[str, Any]:
    rows, total = customer_service.customer_sales(
        db, ctx, customer_id, clamp_limit(limit), offset
    )
    from app.services.sale import payment_totals

    items = []
    for sale in rows:
        _, balance, pay_status = payment_totals(db, ctx, sale)
        paid = sale.total_amount - balance
        items.append(
            CustomerSaleOut(
                id=sale.id,
                transaction_number=sale.transaction_number,
                sale_date=sale.sale_date,
                total_amount=sale.total_amount,
                amount_paid=paid,
                balance=balance,
                payment_status=pay_status,
                status=sale.status,
                created_at=sale.created_at,
            )
        )
    return {"items": items, "limit": clamp_limit(limit), "offset": offset, "total": total}


@router.get("/{customer_id}/summary", response_model=CustomerSummaryOut)
def customer_summary(
    customer_id: UUID,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return customer_service.customer_summary(db, ctx, customer_id)


@router.get("/{customer_id}/statement", response_model=CustomerStatementOut)
def customer_statement(
    customer_id: UUID,
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    """PRD §10.3: charges and payments in a date range with opening/closing balance."""
    return statement_service.customer_statement(db, ctx, customer_id, date_from, date_to)


@router.post("/{customer_id}/reminders", response_model=ReminderOut, status_code=201)
def prepare_reminder(
    customer_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(RequireStaff),
) -> Any:
    """Prepare a balance reminder (Journey G). Recorded in the audit log; never sent
    by the server — the client opens WhatsApp or the share sheet for the user."""
    return statement_service.prepare_reminder(db, ctx, customer_id, ip=client_ip(request))
