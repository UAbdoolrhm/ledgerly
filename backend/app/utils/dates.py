"""Business-local date boundaries for reports (PRD §11).

All stored timestamps are UTC; every daily/weekly/monthly grouping happens
on the business's local calendar (IANA timezone from ``businesses.timezone``).
"""

from __future__ import annotations

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.utils.money import ZERO


def business_tz(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name)
    except Exception:
        return ZoneInfo("UTC")


def local_today(tz_name: str) -> date:
    return datetime.now(UTC).astimezone(business_tz(tz_name)).date()


def day_bounds_utc(day: date, tz_name: str) -> tuple[datetime, datetime]:
    """[start, end) UTC datetimes for a business-local calendar day."""
    tz = business_tz(tz_name)
    start = datetime.combine(day, time.min, tzinfo=tz).astimezone(UTC)
    end = datetime.combine(day + timedelta(days=1), time.min, tzinfo=tz).astimezone(
        UTC
    )
    return start, end


def range_bounds_utc(
    start_day: date | None, end_day: date | None, tz_name: str
) -> tuple[datetime | None, datetime | None]:
    start = day_bounds_utc(start_day, tz_name)[0] if start_day else None
    end = day_bounds_utc(end_day, tz_name)[1] if end_day else None
    return start, end


def week_start(day: date) -> date:
    """ISO week start (Monday)."""
    return day - timedelta(days=day.weekday())


def month_start(day: date) -> date:
    return day.replace(day=1)


def year_start(day: date) -> date:
    return day.replace(month=1, day=1)


def period_key(day: date, grain: str) -> str:
    if grain == "day":
        return day.isoformat()
    if grain == "week":
        ws = week_start(day)
        return f"{ws.isocalendar().year}-W{ws.isocalendar().week:02d}"
    if grain == "month":
        return f"{day.year:04d}-{day.month:02d}"
    if grain == "year":
        return f"{day.year:04d}"
    raise ValueError(f"unsupported grain: {grain}")


def local_date_of(ts: datetime, tz_name: str) -> date:
    """Convert a stored UTC timestamp to the business-local date."""
    if ts.tzinfo is None:
        ts = ts.replace(tzinfo=UTC)
    return ts.astimezone(business_tz(tz_name)).date()


__all__ = [
    "ZERO",
    "business_tz",
    "day_bounds_utc",
    "local_date_of",
    "local_today",
    "month_start",
    "period_key",
    "range_bounds_utc",
    "week_start",
    "year_start",
]
