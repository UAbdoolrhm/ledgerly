"""Customer statements and balance reminders (PRD §10.3, Journey G)."""

from __future__ import annotations

from decimal import Decimal

from tests.conftest import CSRFClient, create_business, register


def _customer(client: CSRFClient, phone: str | None = "08031234567") -> str:
    resp = client.post("/api/v1/customers", json={"full_name": "Ada Obi", "phone_number": phone})
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


def _sale(client: CSRFClient, customer_id: str, day: str, price: str, paid: str = "0") -> dict:
    body = {
        "customer_id": customer_id,
        "sale_date": day,
        "items": [{"product_name": "Fabric", "quantity": "1", "unit_price": price}],
        "amount_paid": paid,
        "payment_method": "cash" if Decimal(paid) > 0 else None,
        # Payments count on their own date (PRD §5.8); pin it for a stable test.
        "payment_date": f"{day}T10:00:00Z" if Decimal(paid) > 0 else None,
    }
    resp = client.post("/api/v1/sales", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_statement_running_balance_and_opening_balance(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    cid = _customer(client)
    _sale(client, cid, "2026-11-20", "5000", paid="1000")
    _sale(client, cid, "2026-12-03", "20000")
    voided = _sale(client, cid, "2026-12-05", "999")
    client.post(f"/api/v1/sales/{voided['id']}/void", json={"reason": "Entered twice"})

    full = client.get(f"/api/v1/customers/{cid}/statement", params={"to": "2026-12-31"}).json()
    assert Decimal(full["opening_balance"]) == 0
    assert Decimal(full["closing_balance"]) == Decimal("24000")
    assert [e["type"] for e in full["entries"]] == ["sale", "payment", "sale"]
    assert [Decimal(e["balance"]) for e in full["entries"]] == [
        Decimal("5000"), Decimal("4000"), Decimal("24000")
    ]

    december = client.get(
        f"/api/v1/customers/{cid}/statement", params={"from": "2026-12-01", "to": "2026-12-31"}
    ).json()
    assert Decimal(december["opening_balance"]) == Decimal("4000")
    assert Decimal(december["total_charges"]) == Decimal("20000")
    assert Decimal(december["closing_balance"]) == Decimal("24000")
    assert len(december["entries"]) == 1


def test_statement_rejects_inverted_range(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    cid = _customer(client)
    resp = client.get(
        f"/api/v1/customers/{cid}/statement", params={"from": "2026-12-31", "to": "2026-12-01"}
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "invalid_date_range"


def test_reminder_message_link_and_audit(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, name="Bola Fabrics")
    cid = _customer(client)
    _sale(client, cid, "2026-12-03", "25000")

    resp = client.post(f"/api/v1/customers/{cid}/reminders")
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["message"] == (
        "Hello Ada, this is Bola Fabrics. Your balance with us is ₦25,000 "
        "for purchases on 3 Dec. Thank you."
    )
    assert body["whatsapp_url"].startswith("https://wa.me/2348031234567?text=Hello%20Ada")

    summary = client.get(f"/api/v1/customers/{cid}/summary").json()
    assert summary["last_reminder_at"] is not None


def test_reminder_needs_a_balance(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    cid = _customer(client, phone=None)
    _sale(client, cid, "2026-12-03", "1000", paid="1000")
    resp = client.post(f"/api/v1/customers/{cid}/reminders")
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "no_outstanding_balance"


def test_statement_is_tenant_isolated(client: CSRFClient):
    register(client, "a@example.com")
    create_business(client, name="Biz A")
    cid = _customer(client)
    client.post("/api/v1/auth/logout")
    register(client, "b@example.com")
    create_business(client, name="Biz B")
    assert client.get(f"/api/v1/customers/{cid}/statement").status_code == 404
    assert client.post(f"/api/v1/customers/{cid}/reminders").status_code == 404


def test_customer_list_includes_totals(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    cid = _customer(client)
    _sale(client, cid, "2026-12-03", "25000", paid="5000")
    row = client.get("/api/v1/customers").json()["items"][0]
    assert Decimal(row["total_purchases"]) == Decimal("25000")
    assert Decimal(row["outstanding_balance"]) == Decimal("20000")
    assert row["last_purchase_at"] == "2026-12-03"
