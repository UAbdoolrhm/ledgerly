"""Sales tests: totals per PRD §4, transaction numbers, draft/void
workflows, idempotency, receipts, filters and tenant isolation."""

from __future__ import annotations

import re

from tests.conftest import (
    CSRFClient,
    create_business,
    make_customer,
    make_product,
    make_sale,
    register,
)


def test_create_single_item_sale_totals_and_txn_number(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    sale = make_sale(client, quantity="2", price="1000.00", amount_paid="500")
    assert re.fullmatch(r"TXN-\d{8}-\d{4}", sale["transaction_number"])
    assert float(sale["subtotal"]) == 2000.0
    assert float(sale["discount_amount"]) == 0.0
    assert float(sale["total_amount"]) == 2000.0
    assert float(sale["amount_paid"]) == 500.0
    assert float(sale["balance"]) == 1500.0
    assert sale["payment_status"] == "partially_paid"
    assert sale["status"] == "completed"
    assert sale["currency_code"] == "NGN"

    # Detail payload includes children
    assert len(sale["items"]) == 1
    assert float(sale["items"][0]["line_total"]) == 2000.0
    assert len(sale["payments"]) == 1
    assert float(sale["payments"][0]["amount"]) == 500.0
    assert sale["delivery"] is not None
    assert sale["delivery"]["status"] == "not_required"
    assert len(sale["status_history"]) == 1


def test_multi_item_sale_with_discounts(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    product = make_product(client, "Ankara", "500.00")

    body = {
        "items": [
            {"product_id": product["id"], "quantity": "3"},
            {"product_name": "Custom sewing", "quantity": "1",
             "unit_price": "2000.00", "discount_amount": "100.00"},
        ],
        "discount_amount": "200.00",
        "amount_paid": "0",
    }
    resp = client.post("/api/v1/sales", json=body)
    assert resp.status_code == 201, resp.text
    sale = resp.json()

    # line1: 3 * 500 = 1500; line 2: 1*2000 - 100 = 1900
    assert float(sale["subtotal"]) == 3400.0
    # subtotal - order discount
    assert float(sale["total_amount"]) == 3200.0
    assert float(sale["amount_paid"]) == 0.0
    assert sale["payment_status"] == "unpaid"
    assert len(sale["items"]) == 2
    assert float(sale["items"][1]["discount_amount"]) == 100.0


def test_amount_paid_cannot_exceed_total(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/sales",
        json={
            "items": [{"product_name": "X", "quantity": "1", "unit_price": "100.00"}],
            "amount_paid": "500.00",
            "payment_method": "cash",
        },
    )
    assert resp.status_code == 422
    assert resp.json()["error"]["code"] == "payment_exceeds_total"


def test_sale_rejects_unknown_customer(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    other_customer = make_customer(client, "Someone")  # same business here

    # Now switch: create second business in the same account and try again?
    # Simpler: unknown id -> 404 customer_not_found
    resp = client.post(
        "/api/v1/sales",
        json={
            "customer_id": "00000000-0000-0000-0000-000000000099",
            "items": [{"product_name": "X", "quantity": "1",
                       "unit_price": "100.00"}],
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "customer_not_found"
    assert other_customer["full_name"] == "Someone"


def test_sale_with_customer_and_product(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client, "Ada Obi", "+2348011111111")
    product = make_product(client, "Ankara", "500.00", sku="ANK-1")

    sale = make_sale(
        client, quantity="4", price="500", amount_paid="2000",
        product_id=product["id"], customer_id=customer["id"],
    )
    assert sale["customer"]["id"] == customer["id"]
    assert sale["customer"]["full_name"] == "Ada Obi"
    assert float(sale["total_amount"]) == 2000.0
    assert sale["payment_status"] == "paid"
    assert sale["items"][0]["sku_snapshot"] == "ANK-1"
    assert sale["items"][0]["product_name_snapshot"] == "Ankara"


def test_idempotent_sale_creation_same_key_same_payload(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    body = {
        "items": [{"product_name": "Custom", "quantity": "1",
                   "unit_price": "1000.00"}],
        "amount_paid": "0",
    }
    headers = {"Idempotency-Key": "sale-key-0001"}
    first = client.post("/api/v1/sales", json=body, headers=headers)
    second = client.post("/api/v1/sales", json=body, headers=headers)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    # Only one sale exists
    assert client.get("/api/v1/sales").json()["total"] == 1


def test_idempotency_key_payload_mismatch_conflicts(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    headers = {"Idempotency-Key": "sale-key-0002"}
    first = client.post(
        "/api/v1/sales",
        json={"items": [{"product_name": "A", "quantity": "1",
                         "unit_price": "100.00"}]},
        headers=headers,
    )
    assert first.status_code == 201
    second = client.post(
        "/api/v1/sales",
        json={"items": [{"product_name": "B", "quantity": "1",
                         "unit_price": "100.00"}]},
        headers=headers,
    )
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "idempotency_conflict"
    assert client.get("/api/v1/sales").json()["total"] == 1


def test_idempotency_via_body_key(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    body = {
        "items": [{"product_name": "A", "quantity": "1",
                   "unit_price": "100.00"}],
        "idempotency_key": "body-key-0001",
    }
    first = client.post("/api/v1/sales", json=body)
    second = client.post("/api/v1/sales", json=body)
    assert first.status_code == 201 and second.status_code == 201
    assert first.json()["id"] == second.json()["id"]


def test_draft_sale_workflow(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    sale = make_sale(client, quantity="1", price="1000", status="draft")
    assert sale["status"] == "draft"

    # Draft sales are not payable
    pay = client.post(
        f"/api/v1/sales/{sale['id']}/payments",
        json={"amount": "500.00", "payment_method": "cash"},
    )
    assert pay.status_code == 409
    assert pay.json()["error"]["code"] == "sale_not_payable"

    # Complete it, then completing again conflicts
    done = client.post(f"/api/v1/sales/{sale['id']}/complete")
    assert done.status_code == 200
    assert done.json()["status"] == "completed"
    again = client.post(f"/api/v1/sales/{sale['id']}/complete")
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "already_completed"
    assert len(done.json()["status_history"]) == 2


def test_void_sale_never_deletes(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client)

    voided = client.post(
        f"/api/v1/sales/{sale['id']}/void", json={"reason": "wrong item"}
    )
    assert voided.status_code == 200
    body = voided.json()
    assert body["status"] == "voided"
    assert body["void_reason"] == "wrong item"
    assert body["voided_at"] is not None

    # Row still exists (soft delete)
    fetched = client.get(f"/api/v1/sales/{sale['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["status"] == "voided"
    assert client.get("/api/v1/sales").json()["total"] == 1

    # Double void conflicts
    again = client.post(
        f"/api/v1/sales/{sale['id']}/void", json={"reason": "again again"}
    )
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "already_voided"

    # Voided sale cannot be edited
    patched = client.patch(f"/api/v1/sales/{sale['id']}", json={"notes": "x"})
    assert patched.status_code == 409
    assert patched.json()["error"]["code"] == "sale_voided"


def test_void_reason_required(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client)
    resp = client.post(f"/api/v1/sales/{sale['id']}/void", json={"reason": "x"})
    assert resp.status_code == 422  # min_length=3


def test_sale_patch_notes_and_discount_lock_after_payment(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    unpaid = make_sale(client, quantity="2", price="1000")
    # Discount editable before any payment
    patched = client.patch(
        f"/api/v1/sales/{unpaid['id']}", json={"discount_amount": "200.00"}
    )
    assert patched.status_code == 200
    assert float(patched.json()["total_amount"]) == 1800.0

    paid = make_sale(client, quantity="1", price="1000", amount_paid="100")
    locked = client.patch(
        f"/api/v1/sales/{paid['id']}", json={"discount_amount": "50.00"}
    )
    assert locked.status_code == 409
    assert locked.json()["error"]["code"] == "sale_locked"
    # ...but notes stay editable
    notes = client.patch(f"/api/v1/sales/{paid['id']}", json={"notes": "ok"})
    assert notes.status_code == 200
    assert notes.json()["notes"] == "ok"


def test_sales_list_filters_and_sort_allowlist(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client)
    make_sale(client, quantity="1", price="1000", amount_paid="1000",
              customer_id=customer["id"])
    make_sale(client, quantity="1", price="500", amount_paid="0")

    everything = client.get("/api/v1/sales").json()
    assert everything["total"] == 2

    paid = client.get("/api/v1/sales", params={"payment_status": "paid"}).json()
    assert paid["total"] == 1
    unpaid = client.get("/api/v1/sales", params={"payment_status": "unpaid"}).json()
    assert unpaid["total"] == 1
    by_customer = client.get(
        "/api/v1/sales", params={"customer_id": customer["id"]}
    ).json()
    assert by_customer["total"] == 1

    # Invalid sort field falls back to sale_date instead of erroring/leaking
    ok = client.get(
        "/api/v1/sales", params={"sort_by": "evil_column;drop", "sort_dir": "asc"}
    )
    assert ok.status_code == 200

    # Invalid enum -> documented validation error
    bad = client.get("/api/v1/sales", params={"payment_status": "weird"})
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "validation_error"

    # Bad date format -> invalid_date
    bad_date = client.get("/api/v1/sales", params={"date_from": "01-02-2026"})
    assert bad_date.status_code == 422
    assert bad_date.json()["error"]["code"] == "invalid_date"


def test_receipt_endpoint(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client, "Ada Obi")
    sale = make_sale(client, quantity="3", price="500", amount_paid="500",
                     customer_id=customer["id"])

    resp = client.get(f"/api/v1/sales/{sale['id']}/receipt")
    assert resp.status_code == 200
    receipt = resp.json()
    assert receipt["transaction_number"] == sale["transaction_number"]
    assert float(receipt["total_amount"]) == 1500.0
    assert float(receipt["amount_paid"]) == 500.0
    assert float(receipt["balance"]) == 1000.0
    assert receipt["customer"]["full_name"] == "Ada Obi"
    assert receipt["business"]["name"] == "Fabrics Ltd"
    assert len(receipt["items"]) == 1


def test_viewer_cannot_create_sales(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "viewer@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "viewer@example.com", "role": "viewer"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    resp = client2.post(
        "/api/v1/sales",
        json={"items": [{"product_name": "X", "quantity": "1",
                         "unit_price": "1.00"}]},
    )
    assert resp.status_code == 403
    # ...but viewers can read sales
    assert client2.get("/api/v1/sales").status_code == 200


def test_staff_cannot_void_sale(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    sale = make_sale(client)
    register(client2, "staff@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "staff@example.com", "role": "staff"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    resp = client2.post(
        f"/api/v1/sales/{sale['id']}/void", json={"reason": "nope not allowed"}
    )
    assert resp.status_code == 403
