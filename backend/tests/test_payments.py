"""Payment tests: append-only ledger, overrun prevention, voiding,
idempotency, concurrent writers and tenant isolation."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from tests.conftest import (
    CSRFClient,
    create_business,
    login,
    make_sale,
    register,
)


def _pay(client: CSRFClient, sale_id: str, amount: str, method: str = "cash",
         **extra):
    body = {"amount": amount, "payment_method": method}
    body.update(extra)
    return client.post(f"/api/v1/sales/{sale_id}/payments", json=body)


def test_partial_then_full_payment(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="400")

    first = _pay(client, sale["id"], "300.00", "bank_transfer")
    assert first.status_code == 201, first.text
    assert float(first.json()["amount"]) == 300.0
    assert first.json()["status"] == "recorded"
    assert first.json()["currency_code"] == "NGN"

    second = _pay(client, sale["id"], "300.00")
    assert second.status_code == 201

    detail = client.get(f"/api/v1/sales/{sale['id']}").json()
    assert float(detail["amount_paid"]) == 1000.0
    assert float(detail["balance"]) == 0.0
    assert detail["payment_status"] == "paid"
    assert len(detail["payments"]) == 3


def test_multiple_payments_and_listing(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="5000")

    _pay(client, sale["id"], "2000.00")
    _pay(client, sale["id"], "1500.00")

    for_sale = client.get(f"/api/v1/sales/{sale['id']}/payments").json()
    assert len(for_sale["items"]) == 2
    assert float(for_sale["sale"]["amount_paid"]) == 3500.0
    assert float(for_sale["sale"]["balance"]) == 1500.0
    assert for_sale["sale"]["payment_status"] == "partially_paid"

    everything = client.get("/api/v1/payments").json()
    assert everything["total"] == 2
    only_this = client.get("/api/v1/payments", params={"sale_id": sale["id"]}).json()
    assert only_this["total"] == 2


def test_payment_overrun_rejected(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="600")

    resp = _pay(client, sale["id"], "500.00")  # 600 + 500 > 1000
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "payment_overrun"

    # Nothing was recorded — the failed transaction rolled back
    detail = client.get(f"/api/v1/sales/{sale['id']}").json()
    assert float(detail["amount_paid"]) == 600.0
    assert len(detail["payments"]) == 1


def test_exact_balance_payment_allowed(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="600")
    resp = _pay(client, sale["id"], "400.00")
    assert resp.status_code == 201
    # One cent more is not
    sale2 = make_sale(client, quantity="1", price="1000")
    assert _pay(client, sale2["id"], "1000.01").status_code == 409


def test_payment_on_draft_or_voided_sale_rejected(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    draft = make_sale(client, quantity="1", price="1000", status="draft")
    resp = _pay(client, draft["id"], "100.00")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "sale_not_payable"

    done = make_sale(client, quantity="1", price="1000")
    client.post(f"/api/v1/sales/{done['id']}/void",
                json={"reason": "customer changed mind"})
    void_resp = _pay(client, done["id"], "100.00")
    assert void_resp.status_code == 409


def test_payment_on_unknown_sale_404(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = _pay(client, "00000000-0000-0000-0000-000000000000", "100.00")
    assert resp.status_code == 404


def test_void_payment_removes_it_from_paid_total(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="1000")
    payment_id = client.get(f"/api/v1/sales/{sale['id']}").json()["payments"][0]["id"]

    voided = client.post(
        f"/api/v1/payments/{payment_id}/void",
        json={"reason": "double captured"},
    )
    assert voided.status_code == 200
    body = voided.json()
    assert body["status"] == "voided"

    # Paid total drops back to zero
    detail = client.get(f"/api/v1/sales/{sale['id']}").json()
    assert float(detail["amount_paid"]) == 0.0
    assert detail["payment_status"] == "unpaid"

    # Double void conflicts
    again = client.post(
        f"/api/v1/payments/{payment_id}/void",
        json={"reason": "again again again"},
    )
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "already_voided"

    # Voided payment disappears from the recorded filter but stays listed
    recorded = client.get("/api/v1/payments", params={"status": "recorded"}).json()
    assert recorded["total"] == 0
    voided_list = client.get("/api/v1/payments", params={"status": "voided"}).json()
    assert voided_list["total"] == 1


def test_void_reason_required_and_role(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="1000")
    payment_id = client.get(f"/api/v1/sales/{sale['id']}").json()["payments"][0]["id"]

    # reason too short -> 422
    short = client.post(f"/api/v1/payments/{payment_id}/void", json={"reason": "x"})
    assert short.status_code == 422

    # staff cannot void payments
    register(client2, "staff@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "staff@example.com", "role": "staff"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")
    forbidden = client2.post(
        f"/api/v1/payments/{payment_id}/void",
        json={"reason": "not allowed for staff"},
    )
    assert forbidden.status_code == 403


def test_idempotent_payment(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="5000")
    headers = {"Idempotency-Key": "pay-key-0001"}
    body = {"amount": "1000.00", "payment_method": "cash"}

    first = client.post(f"/api/v1/sales/{sale['id']}/payments",
                        json=body, headers=headers)
    second = client.post(f"/api/v1/sales/{sale['id']}/payments",
                         json=body, headers=headers)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert client.get("/api/v1/payments").json()["total"] == 1

    # Same key, different payload -> conflict
    other = dict(body, amount="2000.00")
    third = client.post(f"/api/v1/sales/{sale['id']}/payments",
                        json=other, headers=headers)
    assert third.status_code == 409
    assert third.json()["error"]["code"] == "idempotency_conflict"
    assert client.get("/api/v1/payments").json()["total"] == 1


def test_concurrent_payments_cannot_overrun_balance(client: CSRFClient):
    """Two writers racing for the last of the balance: exactly one wins."""
    register(client, "owner@example.com")
    create_business(client)
    login(client, "owner@example.com")
    sale = make_sale(client, quantity="1", price="1000")

    # Two independent sessions (separate cookie jars) on the same account.
    from fastapi.testclient import TestClient

    from app.main import app
    from tests.conftest import CSRFClient as _CSRF

    with TestClient(app) as raw2, TestClient(app) as raw3:
        other, third = _CSRF(raw2), _CSRF(raw3)
        login(other, "owner@example.com")
        login(third, "owner@example.com")

        def _attempt(c: CSRFClient):
            return c.post(
                f"/api/v1/sales/{sale['id']}/payments",
                json={"amount": "600.00", "payment_method": "cash"},
            ).status_code

        with ThreadPoolExecutor(max_workers=2) as pool:
            codes = list(pool.map(_attempt, [other, third]))

    # 600 + 600 > 1000, and the overrun check runs under the row lock.
    assert sorted(codes) == [201, 409], codes
    detail = client.get(f"/api/v1/sales/{sale['id']}").json()
    assert float(detail["amount_paid"]) == 600.0


def test_cross_tenant_payment_isolation(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    sale = make_sale(client, quantity="1", price="1000", amount_paid="500")
    payment_id = client.get(f"/api/v1/sales/{sale['id']}").json()["payments"][0]["id"]

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    # Paying another tenant's sale -> 404
    resp = client2.post(
        f"/api/v1/sales/{sale['id']}/payments",
        json={"amount": "10.00", "payment_method": "cash"},
    )
    assert resp.status_code == 404
    # Voiding another tenant's payment -> 404
    assert (
        client2.post(f"/api/v1/payments/{payment_id}/void",
                     json={"reason": "cross tenant attack"}).status_code
        == 404
    )
    # Listings never mix
    assert client2.get("/api/v1/payments").json()["total"] == 0
    assert (
        client2.get(f"/api/v1/sales/{sale['id']}/payments").status_code == 404
    )
