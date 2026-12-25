"""Customer statements and balance reminders (PRD §10.3, Journey G).

A statement lists every completed sale (charge) and recorded payment
(credit) for one customer in a date range, with an opening balance carried
in from before the range and a running balance. Sales count on their
business-local ``sale_date``; payments on the business-local date of
``payment_date`` (PRD §5.8). Voided sales and voided payments are excluded.

Reminders are never sent by the server: it prepares the message and a
WhatsApp link, records an audit event, and the user sends it themselves.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any
from urllib.parse import quote

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.core.errors import ValidationError
from app.models import AuditLog, Payment, Sale
from app.services.audit import record_audit
from app.services.customer import _customer_or_404
from app.utils.dates import local_date_of, local_today
from app.utils.money import money

ZERO = Decimal("0.00")
REMINDER_ACTION = "customer.reminder_prepared"


def _ledger(db: Session, ctx: BusinessContext, customer_id: uuid.UUID) -> list[dict[str, Any]]:
    """Every charge and credit for the customer, oldest first."""
    tz = ctx.business.timezone
    sales = db.execute(
        select(Sale).where(
            Sale.business_id == ctx.business_id,
            Sale.customer_id == customer_id,
            Sale.status == "completed",
        )
    ).scalars().all()
    by_id = {s.id: s for s in sales}
    payments = []
    if by_id:
        payments = db.execute(
            select(Payment).where(
                Payment.business_id == ctx.business_id,
                Payment.sale_id.in_(list(by_id)),
                Payment.status == "recorded",
            )
        ).scalars().all()

    entries: list[dict[str, Any]] = []
    for s in sales:
        entries.append(
            {
                "date": s.sale_date,
                "type": "sale",
                "reference": s.transaction_number,
                "sale_id": s.id,
                "description": "Purchase",
                "charge": money(s.total_amount),
                "credit": ZERO,
                "_order": s.created_at,
            }
        )
    for p in payments:
        sale = by_id[p.sale_id]
        method = (p.payment_method or "").replace("_", " ")
        entries.append(
            {
                "date": local_date_of(p.payment_date, tz),
                "type": "payment",
                "reference": sale.transaction_number,
                "sale_id": sale.id,
                "description": f"Payment ({method})" if method else "Payment",
                "charge": ZERO,
                "credit": money(p.amount),
                "_order": p.created_at,
            }
        )
    # Same day: sales before payments, then by creation time.
    entries.sort(key=lambda e: (e["date"], 0 if e["type"] == "sale" else 1, e["_order"]))
    return entries


def customer_statement(
    db: Session,
    ctx: BusinessContext,
    customer_id: uuid.UUID,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    date_to = date_to or local_today(ctx.business.timezone)
    if date_from and date_from > date_to:
        raise ValidationError("'from' must be on or before 'to'.", code="invalid_date_range")

    opening = ZERO
    running = ZERO
    rows: list[dict[str, Any]] = []
    total_charges = ZERO
    total_credits = ZERO
    for entry in _ledger(db, ctx, customer.id):
        if entry["date"] > date_to:
            break
        delta = entry["charge"] - entry["credit"]
        if date_from and entry["date"] < date_from:
            opening += delta
            running = opening
            continue
        running += delta
        total_charges += entry["charge"]
        total_credits += entry["credit"]
        row = {k: v for k, v in entry.items() if not k.startswith("_")}
        row["balance"] = running
        rows.append(row)

    business = ctx.business
    return {
        "customer": customer,
        "business": {
            "name": business.name,
            "phone_number": business.phone_number,
            "email": business.email,
            "address": business.address,
            "currency_code": business.currency_code,
        },
        "date_from": date_from,
        "date_to": date_to,
        "opening_balance": opening,
        "total_charges": total_charges,
        "total_credits": total_credits,
        "closing_balance": running,
        "entries": rows,
        "generated_at": datetime.now(tz=business_tzinfo(ctx)),
    }


def business_tzinfo(ctx: BusinessContext):
    from app.utils.dates import business_tz

    return business_tz(ctx.business.timezone)


def _format_amount(amount: Decimal, currency: str) -> str:
    symbol = {"NGN": "₦", "USD": "$", "GBP": "£", "EUR": "€", "GHS": "₵"}.get(currency)
    text = f"{amount:,.2f}"
    if text.endswith(".00"):
        text = text[:-3]
    return f"{symbol}{text}" if symbol else f"{currency} {text}"


def _unpaid_sales(entries: list[dict[str, Any]]) -> list[tuple[date, Decimal]]:
    """Sale dates still carrying a balance, oldest first (for the message)."""
    owed: dict[uuid.UUID, Decimal] = {}
    dates: dict[uuid.UUID, date] = {}
    for e in entries:
        owed[e["sale_id"]] = owed.get(e["sale_id"], ZERO) + e["charge"] - e["credit"]
        if e["type"] == "sale":
            dates[e["sale_id"]] = e["date"]
    return sorted((dates[k], v) for k, v in owed.items() if v > 0 and k in dates)


def prepare_reminder(
    db: Session, ctx: BusinessContext, customer_id: uuid.UUID, ip: str | None = None
) -> dict[str, Any]:
    """Build the reminder text + WhatsApp link and record that it was prepared."""
    ctx.require_role("staff", "admin", "owner")
    customer = _customer_or_404(db, ctx.business_id, customer_id)
    entries = _ledger(db, ctx, customer.id)
    balance = sum((e["charge"] - e["credit"] for e in entries), start=ZERO)
    if balance <= 0:
        raise ValidationError(
            "This customer has no outstanding balance.", code="no_outstanding_balance"
        )

    currency = ctx.business.currency_code
    first_name = customer.full_name.split()[0]
    unpaid = _unpaid_sales(entries)
    when = ""
    if unpaid:
        days = [f"{d.day} {d.strftime('%b')}" for d, _ in unpaid[:3]]
        when = f" for purchases on {', '.join(days)}" + (" and others" if len(unpaid) > 3 else "")
    message = (
        f"Hello {first_name}, this is {ctx.business.name}. "
        f"Your balance with us is {_format_amount(balance, currency)}{when}. Thank you."
    )
    whatsapp_url = None
    if customer.phone_number:
        digits = customer.phone_number.lstrip("+")
        whatsapp_url = f"https://wa.me/{digits}?text={quote(message)}"

    record_audit(
        db,
        business_id=ctx.business_id,
        actor_user_id=ctx.user_id,
        action=REMINDER_ACTION,
        entity_type="customer",
        entity_id=customer.id,
        after={"balance": str(balance)},
        ip_address=ip,
    )
    db.commit()
    return {
        "customer_id": customer.id,
        "balance": balance,
        "currency_code": currency,
        "message": message,
        "whatsapp_url": whatsapp_url,
        "prepared_at": datetime.now(tz=business_tzinfo(ctx)),
    }


def last_reminder_at(db: Session, ctx: BusinessContext, customer_id: uuid.UUID) -> datetime | None:
    return db.execute(
        select(AuditLog.created_at)
        .where(
            AuditLog.business_id == ctx.business_id,
            AuditLog.entity_type == "customer",
            AuditLog.entity_id == customer_id,
            AuditLog.action == REMINDER_ACTION,
        )
        .order_by(AuditLog.created_at.desc())
        .limit(1)
    ).scalar()
