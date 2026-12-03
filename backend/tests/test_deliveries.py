"""Delivery tests: one-per-sale, 7-status state machine with history,
address snapshot, payment independence and tenant isolation."""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    make_sale,
    register,
)


def _sale_with_delivery(client: CSRFClient) -> dict:
    resp = client.post(
        "/api/v1/sales",
        json={
            "items": [{"product_name": "Widget", "quantity": "1",
                       "unit_price": "2000.00"}],
            "amount_paid": "0",
            "delivery_required": True,
            "delivery_address": "12 Marina Road, Lagos",
            "delivery_recipient_name": "Ada Obi",
            "delivery_recipient_phone": "+2348011111111",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_delivery_created_with_sale(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    sale = _sale_with_delivery(client)
    assert sale["delivery_status"] == "pending"
    delivery = sale["delivery"]
    assert delivery["status"] == "pending"
    assert delivery["address_snapshot"] == "12 Marina Road, Lagos"
    assert delivery["recipient_name"] == "Ada Obi"
    assert delivery["delivered_at"] is None

    # A sale without delivery gets a not_required record (one per sale)
    plain = make_sale(client)
    detail = client.get(f"/api/v1/sales/{plain['id']}").json()
    assert detail["delivery"]["status"] == "not_required"
    assert detail["delivery_status"] == "not_required"

    listed = client.get("/api/v1/deliveries").json()
    assert listed["total"] == 2
    pending = client.get("/api/v1/deliveries", params={"status": "pending"}).json()
    assert pending["total"] == 1


def test_delivery_requires_address(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/sales",
        json={
            "items": [{"product_name": "W", "quantity": "1",
                       "unit_price": "10.00"}],
            "delivery_required": True,
        },
    )
    assert resp.status_code == 422  # delivery_address required


def test_status_transition_happy_path(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    for status in ("preparing", "dispatched", "delivered"):
        resp = client.post(
            f"/api/v1/deliveries/{delivery_id}/status", json={"status": status}
        )
        assert resp.status_code == 200, resp.text
        assert resp.json()["status"] == status

    final = client.get(f"/api/v1/deliveries/{delivery_id}").json()
    assert final["delivered_at"] is not None

    # History records every transition in order
    history = client.get(f"/api/v1/deliveries/{delivery_id}/history").json()
    statuses = [h["new_status"] for h in history["items"]]
    assert statuses == ["pending", "preparing", "dispatched", "delivered"]
    assert history["items"][1]["previous_status"] == "pending"


def test_invalid_transitions_rejected(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    # pending -> dispatched is allowed, pending -> cancelled is allowed;
    # pending -> delivered directly is allowed too per the state machine,
    # but pending -> not_required is not.
    bad = client.post(
        f"/api/v1/deliveries/{delivery_id}/status",
        json={"status": "not_required"},
    )
    assert bad.status_code == 422
    err = bad.json()["error"]
    assert err["code"] == "invalid_transition"
    assert err["details"]["from"] == "pending"

    # Same status -> 409 no_status_change
    same = client.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "pending"}
    )
    assert same.status_code == 409
    assert same.json()["error"]["code"] == "no_status_change"

    # Unknown status -> validation error
    unknown = client.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "teleported"}
    )
    assert unknown.status_code == 422

    # delivered is terminal
    client.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "delivered"}
    )
    after = client.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "failed"}
    )
    assert after.status_code == 422


def test_failed_can_retry_and_cancelled_can_restart(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    client.post(f"/api/v1/deliveries/{delivery_id}/status",
                json={"status": "failed"})
    retry = client.post(f"/api/v1/deliveries/{delivery_id}/status",
                        json={"status": "pending"})
    assert retry.status_code == 200

    client.post(f"/api/v1/deliveries/{delivery_id}/status",
                json={"status": "cancelled"})
    restart = client.post(f"/api/v1/deliveries/{delivery_id}/status",
                          json={"status": "pending"})
    assert restart.status_code == 200


def test_update_delivery_details(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    resp = client.patch(
        f"/api/v1/deliveries/{delivery_id}",
        json={"notes": "Call before arrival", "recipient_phone": "+2348099999999"},
    )
    assert resp.status_code == 200
    assert resp.json()["notes"] == "Call before arrival"
    assert resp.json()["recipient_phone"] == "+2348099999999"

    # Blank address rejected
    blank = client.patch(
        f"/api/v1/deliveries/{delivery_id}", json={"address_snapshot": "   "}
    )
    assert blank.status_code == 422


def test_delivery_is_independent_of_payment(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    # Unpaid sale can still be delivered (PRD: delivery independent of payment)
    sale = _sale_with_delivery(client)
    assert sale["payment_status"] == "unpaid"
    delivery_id = sale["delivery"]["id"]
    resp = client.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "dispatched"}
    )
    assert resp.status_code == 200

    # And a paid sale with not_required delivery can be switched to pending
    paid = make_sale(client, amount_paid="1000", price="1000")
    paid_delivery = paid["delivery"]
    resp = client.patch(
        f"/api/v1/deliveries/{paid_delivery['id']}",
        json={"address_snapshot": "5 Agege Road"},
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "pending"


def test_viewer_cannot_change_delivery(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    register(client2, "viewer@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "viewer@example.com", "role": "viewer"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    assert client2.get(f"/api/v1/deliveries/{delivery_id}").status_code == 200
    resp = client2.post(
        f"/api/v1/deliveries/{delivery_id}/status", json={"status": "preparing"}
    )
    assert resp.status_code == 403
    patch = client2.patch(
        f"/api/v1/deliveries/{delivery_id}", json={"notes": "nope"}
    )
    assert patch.status_code == 403


def test_cross_tenant_delivery_isolation(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    sale = _sale_with_delivery(client)
    delivery_id = sale["delivery"]["id"]

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    assert client2.get(f"/api/v1/deliveries/{delivery_id}").status_code == 404
    assert (
        client2.get(f"/api/v1/deliveries/{delivery_id}/history").status_code == 404
    )
    assert (
        client2.post(
            f"/api/v1/deliveries/{delivery_id}/status",
            json={"status": "cancelled"},
        ).status_code
        == 404
    )
    assert (
        client2.patch(
            f"/api/v1/deliveries/{delivery_id}", json={"notes": "hijack"}
        ).status_code
        == 404
    )
    assert client2.get("/api/v1/deliveries").json()["total"] == 0
    # The other tenant's sale itself is invisible too
    assert client2.get(f"/api/v1/sales/{sale['id']}").status_code == 404
