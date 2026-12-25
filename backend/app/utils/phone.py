"""Phone number normalization (PRD §5.7).

Every stored phone number is E.164 (``+2348012345678``). Local Nigerian
input (``08012345678``, ``8012345678``) is converted with the default
country code; international numbers are accepted with ``+`` or ``00``.
"""

from __future__ import annotations

import re
from typing import Annotated

from pydantic import BeforeValidator

DEFAULT_COUNTRY_CODE = "234"  # Nigeria (PRD §17: Nigerian numbers by default)

_SEPARATORS = re.compile(r"[\s\-().]")


class PhoneNumberError(ValueError):
    pass


def normalize_phone(
    raw: str | None, default_country_code: str = DEFAULT_COUNTRY_CODE
) -> str | None:
    """Return the E.164 form of ``raw``, ``None`` for blank input.

    Raises ``PhoneNumberError`` when the input cannot be a phone number.
    """
    if raw is None:
        return None
    value = _SEPARATORS.sub("", str(raw).strip())
    if not value:
        return None

    if value.startswith("+"):
        digits = value[1:]
    elif value.startswith("00"):
        digits = value[2:]
    elif value.startswith(default_country_code) and len(value) > 10:
        digits = value  # already includes the country code, just no "+"
    elif value.startswith("0"):
        digits = default_country_code + value[1:]  # national trunk prefix
    else:
        digits = default_country_code + value  # national number without the 0

    if not digits.isdigit():
        raise PhoneNumberError("Phone number can only contain digits, spaces and a leading +.")
    if digits.startswith("0"):
        raise PhoneNumberError("Country code cannot start with 0.")
    # E.164 allows at most 15 digits; 8 is a practical minimum (code + short number).
    if not 8 <= len(digits) <= 15:
        raise PhoneNumberError(
            "Enter a valid phone number, e.g. 0803 123 4567 or +44 20 7946 0958."
        )
    if digits.startswith("234") and len(digits) not in (12, 13):
        # Nigerian numbers: 10 national digits (mobile) or 9 (some landlines).
        raise PhoneNumberError("Nigerian numbers have 11 digits including the leading 0.")
    return f"+{digits}"


def _validate(value: object) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise PhoneNumberError("Phone number must be text.")
    return normalize_phone(value)


# Use in Pydantic schemas: ``phone_number: OptionalPhone = None``.
OptionalPhone = Annotated[str | None, BeforeValidator(_validate)]


def phone_search_digits(query: str) -> str | None:
    """Digits to match inside stored E.164 numbers, or ``None`` if ``query``
    does not look like a phone number. ``0803 12`` → ``80312`` so it matches
    ``+23480312…``."""
    value = _SEPARATORS.sub("", query.strip()).lstrip("+")
    if len(value) < 4 or not value.isdigit():
        return None
    if value.startswith("00"):
        value = value[2:]
    if value.startswith(DEFAULT_COUNTRY_CODE) and len(value) > len(DEFAULT_COUNTRY_CODE) + 2:
        value = value[len(DEFAULT_COUNTRY_CODE):]
    return value.lstrip("0") or None
