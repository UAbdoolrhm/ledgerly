"""Phone normalization (PRD §5.7)."""

from __future__ import annotations

import pytest

from app.utils.phone import PhoneNumberError, normalize_phone, phone_search_digits
from tests.conftest import CSRFClient, create_business, register


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("08031234567", "+2348031234567"),
        ("0803 123 4567", "+2348031234567"),
        ("8031234567", "+2348031234567"),
        ("2348031234567", "+2348031234567"),
        ("+234 803 123 4567", "+2348031234567"),
        ("002348031234567", "+2348031234567"),
        ("+44 20 7946 0958", "+442079460958"),
        ("(0803) 123-4567", "+2348031234567"),
        ("", None),
        ("   ", None),
        (None, None),
    ],
)
def test_normalize_phone(raw, expected):
    assert normalize_phone(raw) == expected


@pytest.mark.parametrize("raw", ["0803123", "080312345678", "phone", "+0123456789", "12"])
def test_normalize_phone_rejects_invalid(raw):
    with pytest.raises(PhoneNumberError):
        normalize_phone(raw)


def test_phone_search_digits():
    assert phone_search_digits("0803 12") == "80312"
    assert phone_search_digits("+234803") == "803"
    assert phone_search_digits("Ada") is None
    assert phone_search_digits("08") is None


def test_customer_phone_is_stored_e164_and_found_by_local_format(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/customers", json={"full_name": "Ada Obi", "phone_number": "0803 123 4567"}
    )
    assert resp.status_code == 201, resp.text
    assert resp.json()["phone_number"] == "+2348031234567"

    found = client.get("/api/v1/customers", params={"q": "08031234"}).json()
    assert [c["full_name"] for c in found["items"]] == ["Ada Obi"]


def test_invalid_customer_phone_is_a_validation_error(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post("/api/v1/customers", json={"full_name": "Ada", "phone_number": "0803"})
    assert resp.status_code == 422
