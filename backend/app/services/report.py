"""Reporting service — definitions follow PRD §11 exactly:

- Gross sales: sum of completed sale totals (after documented discounts).
- Payments received: recorded (non-voided) payments in the period.
- Outstanding balance: per sale max(0, total - recorded payments), summed.
- Pending deliveries: status in pending/preparing/dispatched.
- Transaction count: completed sales in the period.

All day/week/month grouping uses business-local dates (business timezone).
"""

from __future__ import annotations

import csv
import io
import uuid
from collections.abc import Iterable
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dependencies import BusinessContext
from app.models import Customer, Delivery, Payment, Sale, SaleItem
from app.utils.dates import (
    day_bounds_utc,
    local_date_of,
    local_today,
    period_key,
)
from app.utils.money import ZERO, money

GRAINS = {"day", "week", "month", "year"}


def _resolve_range(
    tz_name: str,
    date_from: date | None,
    date_to: date | None,
    default_days: int = 30,
) -> tuple[date, date]:
    today = local_today(tz_name)
    end = date_to or today
    start = date_from or (end - timedelta(days=default_days - 1))
    if start > end:
        start = end
    return start, end


def _paid_map(db: Session, business_id: uuid.UUID) -> dict[uuid.UUID, Decimal]:
    rows = db.execute(
        select(Payment.sale_id, Payment.amount).where(
            Payment.business_id == business_id, Payment.status == "recorded"
        )
    ).all()
    out: dict[uuid.UUID, Decimal] = {}
    for sale_id, amount in rows:
        out[sale_id] = money(out.get(sale_id, ZERO) + amount)
    return out


def _completed_sales_in_range(
    db: Session, business_id: uuid.UUID, start: date, end: date
) -> list[Sale]:
    stmt = select(Sale).where(
        Sale.business_id == business_id,
        Sale.status == "completed",
        Sale.sale_date >= start,
        Sale.sale_date <= end,
    )
    return list(db.execute(stmt).scalars().all())


# --- Overview -----------------------------------------------------------------

def overview(db: Session, ctx: BusinessContext, trend_days: int = 7) -> dict[str, Any]:
    tz_name = ctx.business.timezone
    today = local_today(tz_name)
    day_start, day_end = day_bounds_utc(today, tz_name)
    business_id = ctx.business_id

    all_completed = list(
        db.execute(
            select(Sale).where(
                Sale.business_id == business_id, Sale.status == "completed"
            )
        ).scalars().all()
    )
    paid_map = _paid_map(db, business_id)

    sales_today = money(
        sum((s.total_amount for s in all_completed if s.sale_date == today), ZERO)
    )
    count_today = sum(1 for s in all_completed if s.sale_date == today)

    payments_rows = db.execute(
        select(Payment).where(
            Payment.business_id == business_id,
            Payment.status == "recorded",
            Payment.payment_date >= day_start,
            Payment.payment_date < day_end,
        )
    ).scalars().all()
    payments_today = money(sum((p.amount for p in payments_rows), ZERO))

    outstanding = money(
        sum(
            (
                max(ZERO, s.total_amount - paid_map.get(s.id, ZERO))
                for s in all_completed
            ),
            ZERO,
        )
    )

    pending_statuses = ("pending", "preparing", "dispatched")
    pending_deliveries = db.execute(
        select(Delivery).where(
            Delivery.business_id == business_id,
            Delivery.status.in_(pending_statuses),
        )
    ).scalars().all()

    # Trend over the last N business-local days.
    trend_start = today - timedelta(days=trend_days - 1)
    sales_by_day: dict[date, Decimal] = {}
    count_by_day: dict[date, int] = {}
    for s in all_completed:
        if trend_start <= s.sale_date <= today:
            sales_by_day[s.sale_date] = money(
                sales_by_day.get(s.sale_date, ZERO) + s.total_amount
            )
            count_by_day[s.sale_date] = count_by_day.get(s.sale_date, 0) + 1
    trend_start_utc, _ = day_bounds_utc(trend_start, tz_name)
    payments_by_day: dict[date, Decimal] = {}
    for p in db.execute(
        select(Payment).where(
            Payment.business_id == business_id,
            Payment.status == "recorded",
            Payment.payment_date >= trend_start_utc,
        )
    ).scalars().all():
        d = local_date_of(p.payment_date, tz_name)
        payments_by_day[d] = money(payments_by_day.get(d, ZERO) + p.amount)

    trend = []
    for i in range(trend_days):
        d = trend_start + timedelta(days=i)
        trend.append(
            {
                "date": d,
                "sales_total": sales_by_day.get(d, ZERO),
                "payments_total": payments_by_day.get(d, ZERO),
                "transaction_count": count_by_day.get(d, 0),
            }
        )

    def _brief(s: Sale) -> dict[str, Any]:
        customer = db.get(Customer, s.customer_id) if s.customer_id else None
        paid = paid_map.get(s.id, ZERO)
        balance = max(ZERO, s.total_amount - paid)
        from app.services.sale import derive_payment

        _, _, pay_status = derive_payment(s.total_amount, paid)
        return {
            "id": str(s.id),
            "transaction_number": s.transaction_number,
            "sale_date": s.sale_date,
            "total_amount": s.total_amount,
            "balance": balance,
            "payment_status": pay_status,
            "customer_name": customer.full_name if customer else None,
            "created_at": s.created_at,
        }

    recent = sorted(all_completed, key=lambda s: s.created_at, reverse=True)[:5]
    with_balance = sorted(
        (s for s in all_completed if paid_map.get(s.id, ZERO) < s.total_amount),
        key=lambda s: s.sale_date,
        reverse=True,
    )[:5]
    recent_deliveries = db.execute(
        select(Delivery)
        .where(
            Delivery.business_id == business_id,
            Delivery.status.in_(pending_statuses),
        )
        .order_by(Delivery.created_at.desc())
        .limit(5)
    ).scalars().all()
    pending_brief = []
    for d in recent_deliveries:
        sale = db.get(Sale, d.sale_id)
        customer = db.get(Customer, sale.customer_id) if sale and sale.customer_id else None
        pending_brief.append(
            {
                "id": str(d.id),
                "sale_id": str(d.sale_id),
                "transaction_number": sale.transaction_number if sale else None,
                "status": d.status,
                "address_snapshot": d.address_snapshot,
                "customer_name": customer.full_name if customer else None,
            }
        )

    return {
        "currency_code": ctx.business.currency_code,
        "timezone": tz_name,
        "local_date": today,
        "sales_today": sales_today,
        "payments_today": payments_today,
        "outstanding_balance": outstanding,
        "pending_deliveries": len(pending_deliveries),
        "transaction_count_today": count_today,
        "trend": trend,
        "recent_sales": [_brief(s) for s in recent],
        "recent_pending_payments": [_brief(s) for s in with_balance],
        "recent_pending_deliveries": pending_brief,
    }


# --- Sales / payments reports -------------------------------------------------

def sales_report(
    db: Session,
    ctx: BusinessContext,
    *,
    grain: str = "day",
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    if grain not in GRAINS:
        raise ValueError(f"grain must be one of {sorted(GRAINS)}")
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to)
    sales = _completed_sales_in_range(db, ctx.business_id, start, end)

    buckets: dict[str, dict[str, Any]] = {}
    for s in sales:
        key = period_key(s.sale_date, grain)
        bucket = buckets.setdefault(
            key, {"period": key, "transaction_count": 0, "gross_sales": ZERO}
        )
        bucket["transaction_count"] += 1
        bucket["gross_sales"] = money(bucket["gross_sales"] + s.total_amount)

    rows = []
    for key in sorted(buckets):
        b = buckets[key]
        b["average_sale"] = money(
            b["gross_sales"] / b["transaction_count"]
        ) if b["transaction_count"] else ZERO
        rows.append(b)
    total_gross = money(sum((r["gross_sales"] for r in rows), ZERO))
    total_count = sum(r["transaction_count"] for r in rows)
    return {
        "grain": grain,
        "date_from": start,
        "date_to": end,
        "currency_code": ctx.business.currency_code,
        "rows": rows,
        "totals": {
            "period": "total",
            "transaction_count": total_count,
            "gross_sales": total_gross,
            "average_sale": money(total_gross / total_count) if total_count else ZERO,
        },
    }


def payments_report(
    db: Session,
    ctx: BusinessContext,
    *,
    grain: str = "day",
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    if grain not in GRAINS:
        raise ValueError(f"grain must be one of {sorted(GRAINS)}")
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to)
    start_utc, end_utc = day_bounds_utc(start, tz_name)[0], day_bounds_utc(end, tz_name)[1]
    payments = list(
        db.execute(
            select(Payment).where(
                Payment.business_id == ctx.business_id,
                Payment.status == "recorded",
                Payment.payment_date >= start_utc,
                Payment.payment_date < end_utc,
            )
        ).scalars().all()
    )
    buckets: dict[str, dict[str, Any]] = {}
    for p in payments:
        local_day = local_date_of(p.payment_date, tz_name)
        key = period_key(local_day, grain)
        bucket = buckets.setdefault(
            key, {"period": key, "transaction_count": 0, "payments_received": ZERO}
        )
        bucket["transaction_count"] += 1
        bucket["payments_received"] = money(bucket["payments_received"] + p.amount)
    rows = [buckets[k] for k in sorted(buckets)]
    total = money(sum((r["payments_received"] for r in rows), ZERO))
    return {
        "grain": grain,
        "date_from": start,
        "date_to": end,
        "currency_code": ctx.business.currency_code,
        "rows": rows,
        "totals": {
            "period": "total",
            "transaction_count": sum(r["transaction_count"] for r in rows),
            "payments_received": total,
        },
    }


# --- Debts --------------------------------------------------------------------

def debts_report(
    db: Session,
    ctx: BusinessContext,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to, default_days=3650)
    sales = _completed_sales_in_range(db, ctx.business_id, start, end)
    paid_map = _paid_map(db, ctx.business_id)
    rows = []
    total_outstanding = ZERO
    for s in sales:
        paid = paid_map.get(s.id, ZERO)
        balance = max(ZERO, s.total_amount - paid)
        if balance <= ZERO:
            continue
        customer = db.get(Customer, s.customer_id) if s.customer_id else None
        rows.append(
            {
                "sale_id": str(s.id),
                "transaction_number": s.transaction_number,
                "sale_date": s.sale_date,
                "customer_name": customer.full_name if customer else None,
                "customer_id": str(s.customer_id) if s.customer_id else None,
                "total_amount": s.total_amount,
                "amount_paid": paid,
                "balance": balance,
            }
        )
        total_outstanding = money(total_outstanding + balance)
    rows.sort(key=lambda r: r["balance"], reverse=True)
    return {
        "date_from": start,
        "date_to": end,
        "currency_code": ctx.business.currency_code,
        "rows": rows,
        "total_outstanding": total_outstanding,
        "sale_count": len(rows),
    }


# --- Product / customer / delivery reports ------------------------------------

def products_report(
    db: Session,
    ctx: BusinessContext,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to, default_days=3650)
    stmt = (
        select(SaleItem, Sale)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(
            SaleItem.business_id == ctx.business_id,
            Sale.status == "completed",
            Sale.sale_date >= start,
            Sale.sale_date <= end,
        )
    )
    pairs = db.execute(stmt).all()
    agg: dict[Any, dict[str, Any]] = {}
    for item, sale in pairs:
        key = item.product_id or f"name:{item.product_name_snapshot}"
        entry = agg.setdefault(
            key,
            {
                "product_id": str(item.product_id) if item.product_id else None,
                "product_name": item.product_name_snapshot,
                "quantity_sold": Decimal("0.000"),
                "revenue": ZERO,
                "_sales": set(),
            },
        )
        entry["quantity_sold"] = entry["quantity_sold"] + item.quantity
        entry["revenue"] = money(entry["revenue"] + item.line_total)
        entry["_sales"].add(sale.id)
    rows = []
    for entry in agg.values():
        rows.append(
            {
                "product_id": entry["product_id"],
                "product_name": entry["product_name"],
                "quantity_sold": entry["quantity_sold"],
                "revenue": entry["revenue"],
                "sale_count": len(entry["_sales"]),
            }
        )
    rows.sort(key=lambda r: r["revenue"], reverse=True)
    rows = rows[:limit]
    return {
        "date_from": start,
        "date_to": end,
        "currency_code": ctx.business.currency_code,
        "rows": rows,
        "total_revenue": money(sum((r["revenue"] for r in rows), ZERO)),
    }


def customers_report(
    db: Session,
    ctx: BusinessContext,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
    limit: int = 50,
) -> dict[str, Any]:
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to, default_days=3650)
    sales = _completed_sales_in_range(db, ctx.business_id, start, end)
    paid_map = _paid_map(db, ctx.business_id)
    agg: dict[uuid.UUID, dict[str, Any]] = {}
    for s in sales:
        if s.customer_id is None:
            continue
        paid = paid_map.get(s.id, ZERO)
        balance = max(ZERO, s.total_amount - paid)
        entry = agg.setdefault(
            s.customer_id,
            {
                "customer_id": str(s.customer_id),
                "customer_name": "",
                "sale_count": 0,
                "total_purchases": ZERO,
                "amount_paid": ZERO,
                "outstanding_balance": ZERO,
            },
        )
        entry["sale_count"] += 1
        entry["total_purchases"] = money(entry["total_purchases"] + s.total_amount)
        entry["amount_paid"] = money(entry["amount_paid"] + paid)
        entry["outstanding_balance"] = money(entry["outstanding_balance"] + balance)
    for cid in list(agg):
        customer = db.get(Customer, cid)
        agg[cid]["customer_name"] = customer.full_name if customer else "(deleted)"
    rows = sorted(agg.values(), key=lambda r: r["total_purchases"], reverse=True)[:limit]
    return {
        "date_from": start,
        "date_to": end,
        "currency_code": ctx.business.currency_code,
        "rows": rows,
        "total_outstanding": money(sum((r["outstanding_balance"] for r in rows), ZERO)),
    }


def deliveries_report(
    db: Session,
    ctx: BusinessContext,
    *,
    date_from: date | None = None,
    date_to: date | None = None,
) -> dict[str, Any]:
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to, default_days=3650)
    stmt = (
        select(Delivery, Sale)
        .join(Sale, Sale.id == Delivery.sale_id)
        .where(
            Delivery.business_id == ctx.business_id,
            Sale.sale_date >= start,
            Sale.sale_date <= end,
        )
    )
    pairs = db.execute(stmt).all()
    counts: dict[str, int] = {}
    for delivery, _sale in pairs:
        counts[delivery.status] = counts.get(delivery.status, 0) + 1
    pending = sum(counts.get(s, 0) for s in ("pending", "preparing", "dispatched"))
    return {
        "date_from": start,
        "date_to": end,
        "counts_by_status": counts,
        "pending": pending,
        "delivered": counts.get("delivered", 0),
        "total": sum(counts.values()),
    }


# --- CSV export ---------------------------------------------------------------

def _csv_response(filename: str, header: list[str], rows: Iterable[list[Any]]):
    from fastapi.responses import StreamingResponse

    def generate():
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(header)
        yield buf.getvalue()
        buf.seek(0)
        buf.truncate(0)
        for row in rows:
            writer.writerow(row)
            yield buf.getvalue()
            buf.seek(0)
            buf.truncate(0)

    return StreamingResponse(
        generate(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


def export_report(
    db: Session,
    ctx: BusinessContext,
    report: str,
    *,
    grain: str = "day",
    date_from: date | None = None,
    date_to: date | None = None,
):
    """CSV streaming export — tenant-scoped like every other read."""
    tz_name = ctx.business.timezone
    start, end = _resolve_range(tz_name, date_from, date_to, default_days=3650)
    stamp = f"{start.isoformat()}_{end.isoformat()}"

    if report == "sales":
        data = sales_report(
            db, ctx, grain=grain, date_from=start, date_to=end
        )
        header = ["period", "transaction_count", "gross_sales", "average_sale",
                  "currency_code"]
        rows = [
            [
                r["period"],
                r["transaction_count"],
                str(r["gross_sales"]),
                str(r.get("average_sale", ZERO)),
                data["currency_code"],
            ]
            for r in data["rows"]
        ]
        return _csv_response(f"sales_{stamp}.csv", header, rows)

    if report == "payments":
        data = payments_report(db, ctx, grain=grain, date_from=start, date_to=end)
        header = ["period", "payment_count", "payments_received", "currency_code"]
        rows = [
            [
                r["period"],
                r["transaction_count"],
                str(r["payments_received"]),
                data["currency_code"],
            ]
            for r in data["rows"]
        ]
        return _csv_response(f"payments_{stamp}.csv", header, rows)

    if report == "debts":
        data = debts_report(db, ctx, date_from=start, date_to=end)
        header = ["transaction_number", "sale_date", "customer", "total_amount",
                  "amount_paid", "balance", "currency_code"]
        rows = [
            [
                r["transaction_number"],
                r["sale_date"].isoformat(),
                r["customer_name"] or "",
                str(r["total_amount"]),
                str(r["amount_paid"]),
                str(r["balance"]),
                data["currency_code"],
            ]
            for r in data["rows"]
        ]
        return _csv_response(f"debts_{stamp}.csv", header, rows)

    if report == "products":
        data = products_report(db, ctx, date_from=start, date_to=end)
        header = ["product", "quantity_sold", "revenue", "sale_count", "currency_code"]
        rows = [
            [
                r["product_name"],
                str(r["quantity_sold"]),
                str(r["revenue"]),
                r["sale_count"],
                data["currency_code"],
            ]
            for r in data["rows"]
        ]
        return _csv_response(f"products_{stamp}.csv", header, rows)

    if report == "customers":
        data = customers_report(db, ctx, date_from=start, date_to=end)
        header = ["customer", "sale_count", "total_purchases", "amount_paid",
                  "outstanding_balance", "currency_code"]
        rows = [
            [
                r["customer_name"],
                r["sale_count"],
                str(r["total_purchases"]),
                str(r["amount_paid"]),
                str(r["outstanding_balance"]),
                data["currency_code"],
            ]
            for r in data["rows"]
        ]
        return _csv_response(f"customers_{stamp}.csv", header, rows)

    if report == "deliveries":
        data = deliveries_report(db, ctx, date_from=start, date_to=end)
        header = ["status", "count"]
        rows = [[status, count] for status, count in sorted(data["counts_by_status"].items())]
        return _csv_response(f"deliveries_{stamp}.csv", header, rows)

    from app.core.errors import ValidationError

    raise ValidationError(
        f"Unknown report '{report}'.",
        code="unknown_report",
        details={"supported": ["sales", "payments", "debts", "products",
                               "customers", "deliveries"]},
    )
