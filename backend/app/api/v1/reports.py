"""Report endpoints (PRD §7.10 / §11)."""

from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import BusinessContext, get_business_context
from app.services import report as report_service
from app.utils.pagination import clamp_limit

router = APIRouter(prefix="/reports", tags=["reports"])


def _date(value: str | None, name: str) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        from app.core.errors import ValidationError

        raise ValidationError(
            f"{name} must be YYYY-MM-DD.", code="invalid_date"
        ) from None


def _grain(value: str) -> str:
    if value not in report_service.GRAINS:
        from app.core.errors import ValidationError

        raise ValidationError(
            f"grain must be one of {sorted(report_service.GRAINS)}"
        )
    return value


@router.get("/overview")
def overview(
    trend_days: int = Query(default=7, ge=1, le=30),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.overview(db, ctx, trend_days=trend_days)


@router.get("/sales")
def sales(
    grain: str = Query(default="day"),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.sales_report(
        db,
        ctx,
        grain=_grain(grain),
        date_from=_date(date_from, "date_from"),
        date_to=_date(date_to, "date_to"),
    )


@router.get("/payments")
def payments(
    grain: str = Query(default="day"),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.payments_report(
        db,
        ctx,
        grain=_grain(grain),
        date_from=_date(date_from, "date_from"),
        date_to=_date(date_to, "date_to"),
    )


@router.get("/debts")
def debts(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.debts_report(
        db, ctx, date_from=_date(date_from, "date_from"), date_to=_date(date_to, "date_to")
    )


@router.get("/products")
def products(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.products_report(
        db,
        ctx,
        date_from=_date(date_from, "date_from"),
        date_to=_date(date_to, "date_to"),
        limit=clamp_limit(limit),
    )


@router.get("/customers")
def customers(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.customers_report(
        db,
        ctx,
        date_from=_date(date_from, "date_from"),
        date_to=_date(date_to, "date_to"),
        limit=clamp_limit(limit),
    )


@router.get("/deliveries")
def deliveries(
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Any:
    return report_service.deliveries_report(
        db, ctx, date_from=_date(date_from, "date_from"), date_to=_date(date_to, "date_to")
    )


@router.get("/export")
def export(
    report: str = Query(..., description="sales|payments|debts|products|customers|deliveries"),
    grain: str = Query(default="day"),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    db: Session = Depends(get_db),
    ctx: BusinessContext = Depends(get_business_context),
) -> Response:
    """CSV streaming export — same tenant scope as the JSON reports."""
    return report_service.export_report(
        db,
        ctx,
        report.strip().lower(),
        grain=_grain(grain),
        date_from=_date(date_from, "date_from"),
        date_to=_date(date_to, "date_to"),
    )
