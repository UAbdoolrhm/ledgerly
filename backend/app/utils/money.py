"""Decimal money helpers — no floats anywhere in financial paths."""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import Any

CENTS = Decimal("0.01")
ZERO = Decimal("0.00")


def money(value: Any) -> Decimal:
    """Coerce any input to a 2-dp Decimal (raises on garbage)."""
    if isinstance(value, Decimal):
        d = value
    elif isinstance(value, bool):
        raise InvalidOperation("boolean is not a money value")
    else:
        d = Decimal(str(value))
    return d.quantize(CENTS, rounding=ROUND_HALF_UP)


def money_or_none(value: Any) -> Decimal | None:
    if value is None:
        return None
    return money(value)


def non_negative(value: Decimal) -> bool:
    return value >= ZERO


def line_total(quantity: Decimal, unit_price: Decimal, discount: Decimal) -> Decimal:
    """line_total = max(0, quantity * unit_price - line_discount)."""
    gross = (quantity * unit_price).quantize(CENTS, rounding=ROUND_HALF_UP)
    total = gross - discount
    if total < ZERO:
        return ZERO
    return total


def sale_totals(
    line_totals: list[Decimal], order_discount: Decimal
) -> tuple[Decimal, Decimal, Decimal]:
    """Return (subtotal, total) per PRD §4 Screen 4.

    subtotal = sum(line_total); total = max(0, subtotal - order_discount)
    """
    subtotal = sum(line_totals, ZERO).quantize(CENTS, rounding=ROUND_HALF_UP)
    total = subtotal - order_discount
    if total < ZERO:
        total = ZERO
    return subtotal, total.quantize(CENTS, rounding=ROUND_HALF_UP)
