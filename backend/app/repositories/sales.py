"""Sales ledger repository (tenant-scoped): sales, items, payments,
deliveries, status history and idempotency records."""

from __future__ import annotations

import uuid
from datetime import date
from decimal import Decimal

from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.orm import Session

from app.models import (
    Customer,
    Delivery,
    Payment,
    Sale,
    SaleItem,
    SaleStatusHistory,
    SyncOperation,
)
from app.utils.money import money

# Allowlisted sort fields for the sales list endpoint.
SALE_SORT_FIELDS = {"sale_date", "total_amount", "created_at", "transaction_number"}


def _paid_subquery(business_id: uuid.UUID):
    return (
        select(
            Payment.sale_id.label("sale_id"),
            func.coalesce(func.sum(Payment.amount), 0).label("paid"),
        )
        .where(Payment.business_id == business_id, Payment.status == "recorded")
        .group_by(Payment.sale_id)
        .subquery()
    )


def sales_stmt(
    db: Session,
    business_id: uuid.UUID,
    *,
    status: str | None = None,
    payment_status: str | None = None,
    delivery_status: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    customer_id: uuid.UUID | None = None,
    q: str | None = None,
) -> Select:
    paid = _paid_subquery(business_id)
    stmt = (
        select(Sale)
        .outerjoin(paid, paid.c.sale_id == Sale.id)
        .outerjoin(Customer, and_(Customer.id == Sale.customer_id))
        .where(Sale.business_id == business_id)
    )
    if status:
        stmt = stmt.where(Sale.status == status)
    if date_from:
        stmt = stmt.where(Sale.sale_date >= date_from)
    if date_to:
        stmt = stmt.where(Sale.sale_date <= date_to)
    if customer_id:
        stmt = stmt.where(Sale.customer_id == customer_id)
    if q:
        needle = f"%{q.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Sale.transaction_number).like(needle),
                func.lower(func.coalesce(Customer.full_name, "")).like(needle),
                func.lower(func.coalesce(Customer.phone_number, "")).like(needle),
            )
        )
    if payment_status in {"unpaid", "partially_paid", "paid"}:
        # Derived from total vs recorded payments (voided sales excluded).
        stmt = stmt.where(Sale.status == "completed")
        balance = Sale.total_amount - func.coalesce(paid.c.paid, 0)
        if payment_status == "unpaid":
            stmt = stmt.where(func.coalesce(paid.c.paid, 0) == 0, Sale.total_amount > 0)
        elif payment_status == "partially_paid":
            stmt = stmt.where(func.coalesce(paid.c.paid, 0) > 0, balance > 0)
        else:
            stmt = stmt.where(func.coalesce(paid.c.paid, 0) > 0, balance <= 0)
    if delivery_status:
        stmt = stmt.where(
            Sale.id.in_(
                select(Delivery.sale_id).where(
                    Delivery.business_id == business_id,
                    Delivery.status == delivery_status,
                )
            )
        )
    return stmt


def get_sale(db: Session, business_id: uuid.UUID, sale_id: uuid.UUID) -> Sale | None:
    stmt = select(Sale).where(Sale.id == sale_id, Sale.business_id == business_id)
    return db.execute(stmt).scalar_one_or_none()


def lock_sale(db: Session, business_id: uuid.UUID, sale_id: uuid.UUID) -> Sale | None:
    """SELECT ... FOR UPDATE (PostgreSQL); no-op on SQLite where the
    BEGIN IMMEDIATE transaction already serialises writers."""
    stmt = (
        select(Sale)
        .where(Sale.id == sale_id, Sale.business_id == business_id)
        .with_for_update()
    )
    return db.execute(stmt).scalar_one_or_none()


def list_items(db: Session, business_id: uuid.UUID, sale_id: uuid.UUID) -> list[SaleItem]:
    stmt = (
        select(SaleItem)
        .where(SaleItem.business_id == business_id, SaleItem.sale_id == sale_id)
        .order_by(SaleItem.created_at.asc())
    )
    return list(db.execute(stmt).scalars().all())


def list_payments(db: Session, business_id: uuid.UUID, sale_id: uuid.UUID) -> list[Payment]:
    stmt = (
        select(Payment)
        .where(Payment.business_id == business_id, Payment.sale_id == sale_id)
        .order_by(Payment.payment_date.asc(), Payment.created_at.asc())
    )
    return list(db.execute(stmt).scalars().all())


def get_payment(
    db: Session, business_id: uuid.UUID, payment_id: uuid.UUID
) -> Payment | None:
    stmt = select(Payment).where(
        Payment.id == payment_id, Payment.business_id == business_id
    )
    return db.execute(stmt).scalar_one_or_none()


def get_delivery_for_sale(
    db: Session, business_id: uuid.UUID, sale_id: uuid.UUID
) -> Delivery | None:
    stmt = select(Delivery).where(
        Delivery.business_id == business_id, Delivery.sale_id == sale_id
    )
    return db.execute(stmt).scalar_one_or_none()


def get_delivery(
    db: Session, business_id: uuid.UUID, delivery_id: uuid.UUID
) -> Delivery | None:
    stmt = select(Delivery).where(
        Delivery.id == delivery_id, Delivery.business_id == business_id
    )
    return db.execute(stmt).scalar_one_or_none()


def list_sale_status_history(
    db: Session, business_id: uuid.UUID, sale_id: uuid.UUID
) -> list[SaleStatusHistory]:
    stmt = (
        select(SaleStatusHistory)
        .where(
            SaleStatusHistory.business_id == business_id,
            SaleStatusHistory.sale_id == sale_id,
        )
        .order_by(SaleStatusHistory.created_at.asc())
    )
    return list(db.execute(stmt).scalars().all())


def recorded_payments_sum(db: Session, business_id: uuid.UUID, sale_id: uuid.UUID) -> Decimal:
    total = db.execute(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.business_id == business_id,
            Payment.sale_id == sale_id,
            Payment.status == "recorded",
        )
    ).scalar()
    return money(total or 0)


def next_transaction_number(business_id: uuid.UUID, sale_date: date) -> str:
    """TXN-YYYYMMDD-#### where #### is a per-business, per-day sequence.

    The caller must hold the business row lock (see
    repositories.businesses.lock_business) so concurrent creations serialise.
    Uniqueness is additionally enforced by uq_sales_business_transaction_number;
    the service retries on conflict.
    """
    return f"TXN-{sale_date.strftime('%Y%m%d')}-0001"


def count_sales_on_date(
    db: Session, business_id: uuid.UUID, sale_date: date
) -> int:
    stmt = select(func.count()).select_from(Sale).where(
        Sale.business_id == business_id, Sale.sale_date == sale_date
    )
    return int(db.execute(stmt).scalar() or 0)


def build_transaction_number(business_id: uuid.UUID, sale_date: date, count: int) -> str:
    return f"TXN-{sale_date.strftime('%Y%m%d')}-{count + 1:04d}"


# --- Idempotency (sync_operations) -----------------------------------------

def get_idempotency(
    db: Session, business_id: uuid.UUID, key: str
) -> SyncOperation | None:
    stmt = select(SyncOperation).where(
        SyncOperation.business_id == business_id,
        SyncOperation.idempotency_key == key,
    )
    return db.execute(stmt).scalar_one_or_none()
