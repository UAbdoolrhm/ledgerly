"""Sync protocol tests: push (idempotent batched ops), pull (cursor
paging), status, role gates and tenant isolation."""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    make_sale,
    register,
)


def test_status_reports_counts_and_supported_operations(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_sale(client, quantity="1", price="1000", amount_paid="100")

    resp = client.get("/api/v1/sync/status")
    assert resp.status_code == 200
    body = resp.json()
    assert body["entity_counts"]["sale"] == 1
    assert body["entity_counts"]["payment"] == 1
    assert body["entity_counts"]["customer"] == 0
    assert body["latest_updated_at"] is not None
    assert body["next_cursor"] is not None
    assert set(body["supported_operations"]) == {
        "customer.create", "product.create", "sale.create", "payment.create"
    }


def test_push_customer_and_product(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    resp = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {
                    "idempotency_key": "sync-cust-0001",
                    "operation_type": "customer.create",
                    "entity_type": "customer",
                    "payload": {"full_name": "Offline Customer",
                                "phone_number": "+2348010000001"},
                },
                {
                    "idempotency_key": "sync-prod-0001",
                    "operation_type": "product.create",
                    "entity_type": "product",
                    "payload": {"name": "Offline Product",
                                "selling_price": "750.00"},
                },
            ]
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["applied"] == 2
    assert body["errors"] == 0
    assert body["results"][0]["entity_id"] is not None

    assert client.get("/api/v1/customers").json()["total"] == 1
    assert client.get("/api/v1/products").json()["total"] == 1

    # Replaying the same batch -> duplicates, no new rows
    again = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {
                    "idempotency_key": "sync-cust-0001",
                    "operation_type": "customer.create",
                    "entity_type": "customer",
                    "payload": {"full_name": "Offline Customer",
                                "phone_number": "+2348010000001"},
                },
            ]
        },
    )
    assert again.status_code == 200
    assert again.json()["duplicates"] == 1
    assert client.get("/api/v1/customers").json()["total"] == 1


def test_push_sale_and_payment_operations(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    sale_payload = {
        "items": [{"product_name": "Queued sale", "quantity": "2",
                   "unit_price": "500.00"}],
        "amount_paid": "0",
    }
    resp = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "sync-sale-0001",
                 "operation_type": "sale.create", "entity_type": "sale",
                 "payload": sale_payload},
            ]
        },
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["applied"] == 1
    sale_id = resp.json()["results"][0]["entity_id"]
    assert sale_id

    # Pay the sale through sync
    pay = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "sync-pay-0001",
                 "operation_type": "payment.create", "entity_type": "payment",
                 "payload": {"sale_id": sale_id, "amount": "500.00",
                             "payment_method": "cash"}},
            ]
        },
    )
    assert pay.status_code == 200, pay.text
    assert pay.json()["applied"] == 1

    detail = client.get(f"/api/v1/sales/{sale_id}").json()
    assert float(detail["amount_paid"]) == 500.0
    assert detail["payment_status"] == "partially_paid"

    # Same keys again -> both duplicate
    replay = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "sync-sale-0001",
                 "operation_type": "sale.create", "entity_type": "sale",
                 "payload": sale_payload},
                {"idempotency_key": "sync-pay-0001",
                 "operation_type": "payment.create", "entity_type": "payment",
                 "payload": {"sale_id": sale_id, "amount": "500.00",
                             "payment_method": "cash"}},
            ]
        },
    )
    assert replay.json()["duplicates"] == 2
    assert client.get("/api/v1/sales").json()["total"] == 1


def test_push_reports_errors_without_failing_batch(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    resp = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                # Overrunning payment -> per-op error
                {"idempotency_key": "sync-err-0001",
                 "operation_type": "payment.create", "entity_type": "payment",
                 "payload": {"sale_id": "00000000-0000-0000-0000-000000000000",
                             "amount": "10.00", "payment_method": "cash"}},
                # Valid op after the error still applies
                {"idempotency_key": "sync-cust-0009",
                 "operation_type": "customer.create", "entity_type": "customer",
                 "payload": {"full_name": "After Error"}},
            ]
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["errors"] == 1
    assert body["applied"] == 1
    assert body["results"][0]["error"]["code"] == "not_found"
    assert client.get("/api/v1/customers").json()["total"] == 1


def test_push_rejects_unsupported_operation(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "sync-bad-0001",
                 "operation_type": "sale.delete", "entity_type": "sale",
                 "payload": {}},
            ]
        },
    )
    assert resp.status_code == 422  # schema-level rejection
    # Empty batch rejected too
    empty = client.post("/api/v1/sync/push", json={"operations": []})
    assert empty.status_code == 422


def test_pull_returns_changes_and_pages_with_cursor(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_sale(client, quantity="1", price="1000")
    make_sale(client, quantity="1", price="500")

    first = client.get("/api/v1/sync/pull", params={"limit": 2})
    assert first.status_code == 200
    body = first.json()
    assert len(body["changes"]) == 2
    assert body["has_more"] is True
    assert body["server_time"]
    entity_ids = {c["entity_id"] for c in body["changes"]}
    assert len(entity_ids) == 2

    # Next page with the cursor
    second = client.get(
        "/api/v1/sync/pull",
        params={"cursor": body["cursor"], "limit": 100},
    )
    assert second.status_code == 200
    page2 = second.json()
    # Remaining changes (sale items aren't entities; sales + delivery records)
    assert len(page2["changes"]) >= 1
    assert not ({c["entity_id"] for c in page2["changes"]} & entity_ids)

    # Changes carry serialized column data keyed by entity id
    sample = page2["changes"][0]
    assert sample["entity_type"] in {"sale", "customer", "product",
                                     "payment", "delivery"}
    assert sample["operation"] in {"created", "updated"}
    assert isinstance(sample["data"], dict)

    # Invalid cursor -> documented error
    bad = client.get("/api/v1/sync/pull", params={"cursor": "not-a-date"})
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "invalid_cursor"


def test_pull_with_no_cursor_returns_empty_state(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    body = client.get("/api/v1/sync/pull").json()
    assert body["changes"] == []
    assert body["has_more"] is False


def test_viewer_can_pull_but_not_push(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    business = create_business(client)
    make_sale(client)
    register(client2, "viewer@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "viewer@example.com", "role": "viewer"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    assert client2.get("/api/v1/sync/status").status_code == 200
    pull = client2.get("/api/v1/sync/pull")
    assert pull.status_code == 200
    assert len(pull.json()["changes"]) > 0

    push = client2.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "viewer-push-01",
                 "operation_type": "customer.create",
                 "entity_type": "customer",
                 "payload": {"full_name": "Nope"}},
            ]
        },
    )
    assert push.status_code == 403


def test_sync_requires_authentication_and_business():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as anon:
        assert anon.get("/api/v1/sync/status").status_code == 401
        assert anon.get("/api/v1/sync/pull").status_code == 401
        # Obtain a CSRF token first (CSRF is checked before auth on writes)
        anon.get("/api/v1/auth/csrf")
        token = anon.cookies.get("ledgerly_csrf")
        push = anon.post(
            "/api/v1/sync/push",
            json={"operations": [
                {"idempotency_key": "anon-push-001",
                 "operation_type": "customer.create",
                 "entity_type": "customer", "payload": {"full_name": "X"}}]},
            headers={"X-CSRF-Token": token} if token else {},
        )
        assert push.status_code == 401


def test_sync_is_tenant_scoped(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    sale = make_sale(client)

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    status = client2.get("/api/v1/sync/status").json()
    assert status["entity_counts"]["sale"] == 0

    pull = client2.get("/api/v1/sync/pull").json()
    assert all(
        c["entity_id"] != sale["id"] for c in pull["changes"]
    )
    assert not any(
        c["entity_type"] == "sale" for c in pull["changes"]
    )

    # Pushing a payment against A's sale from B -> error, not a write
    resp = client2.post(
        "/api/v1/sync/push",
        json={
            "operations": [
                {"idempotency_key": "cross-sync-001",
                 "operation_type": "payment.create", "entity_type": "payment",
                 "payload": {"sale_id": sale["id"], "amount": "10.00",
                             "payment_method": "cash"}},
            ]
        },
    )
    assert resp.status_code == 200
    assert resp.json()["errors"] == 1
