"""Customer repository (tenant-scoped)."""

from __future__ import annotations

import uuid

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.models import Customer, Payment, Sale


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
        stmt = stmt.where(
            or_(
                func.lower(Customer.full_name).like(needle),
                func.lower(Customer.phone_number).like(needle),
                func.lower(func.coalesce(Customer.email, "")).like(needle),
            )
        )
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
