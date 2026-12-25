"""Customer repository (tenant-scoped)."""

from __future__ import annotations

import uuid

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.models import Customer, Payment, Sale
from app.utils.phone import phone_search_digits


def base_stmt(business_id: uuid.UUID) -> Select:
    return select(Customer).where(Customer.business_id == business_id)


def search(
    db: Session,
    business_id: uuid.UUID,
    *,
    q: str | None = None,
    include_archived: bool = False,
) -> Select:
    stmt = base_stmt(business_id)
    if not include_archived:
        stmt = stmt.where(Customer.archived_at.is_(None))
    if q:
        needle = f"%{q.strip().lower()}%"
        conditions = [
            func.lower(Customer.full_name).like(needle),
            func.lower(Customer.phone_number).like(needle),
            func.lower(func.coalesce(Customer.email, "")).like(needle),
        ]
        # Phones are stored as E.164 (+234803…); let "0803…" find them too.
        digits = phone_search_digits(q)
        if digits:
            conditions.append(Customer.phone_number.like(f"%{digits}%"))
        stmt = stmt.where(or_(*conditions))
    return stmt


def sale_summary(db: Session, business_id: uuid.UUID, customer_id: uuid.UUID) -> dict:
    """Customer totals: purchases = completed sale totals, paid = recorded payments."""
    sales_rows = db.execute(
        select(Sale.total_amount, Sale.sale_date, Sale.id).where(
            Sale.business_id == business_id,
            Sale.customer_id == customer_id,
            Sale.status == "completed",
        )
    ).all()
    sale_ids = [r.id for r in sales_rows]
    paid = 0
    if sale_ids:
        paid_rows = db.execute(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.business_id == business_id,
                Payment.sale_id.in_(sale_ids),
                Payment.status == "recorded",
            )
        ).scalar()
        paid = paid_rows or 0
    total = sum((r.total_amount for r in sales_rows), start=0)
    from decimal import Decimal

    from app.utils.money import money

    total_d = money(total)
    paid_d = money(paid)
    balance = total_d - paid_d
    if balance < 0:
        balance = Decimal("0.00")
    most_recent = max((r.sale_date for r in sales_rows), default=None)
    return {
        "total_purchases": total_d,
        "total_amount_paid": paid_d,
        "outstanding_balance": balance,
        "sale_count": len(sales_rows),
        "most_recent_purchase": most_recent,
    }


def list_totals(
    db: Session, business_id: uuid.UUID, customer_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict]:
    """Per-customer totals for one page of the customer list (PRD Screen 7):
    completed-sale value, outstanding balance and most recent purchase date.
    Two grouped queries per page — never one query per customer."""
    if not customer_ids:
        return {}
    from decimal import Decimal

    from app.utils.money import money

    sales = db.execute(
        select(
            Sale.customer_id,
            func.coalesce(func.sum(Sale.total_amount), 0),
            func.max(Sale.sale_date),
        )
        .where(
            Sale.business_id == business_id,
            Sale.customer_id.in_(customer_ids),
            Sale.status == "completed",
        )
        .group_by(Sale.customer_id)
    ).all()
    paid = dict(
        db.execute(
            select(Sale.customer_id, func.coalesce(func.sum(Payment.amount), 0))
            .join(Sale, Payment.sale_id == Sale.id)
            .where(
                Payment.business_id == business_id,
                Payment.status == "recorded",
                Sale.customer_id.in_(customer_ids),
                Sale.status == "completed",
            )
            .group_by(Sale.customer_id)
        ).all()
    )
    out: dict[uuid.UUID, dict] = {}
    for customer_id, total, last_date in sales:
        total_d = money(total)
        balance = total_d - money(paid.get(customer_id, 0))
        out[customer_id] = {
            "total_purchases": total_d,
            "outstanding_balance": max(balance, Decimal("0.00")),
            "last_purchase_at": last_date,
        }
    return out

