"""Customer CRUD, search, archive, summary and isolation tests."""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    make_customer,
    make_sale,
    register,
)


def test_customer_crud(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    created = make_customer(client, "Ada Obi", "+2348011111111")
    assert created["full_name"] == "Ada Obi"
    assert created["archived_at"] is None

    listed = client.get("/api/v1/customers").json()
    assert listed["total"] == 1

    patched = client.patch(
        f"/api/v1/customers/{created['id']}", json={"address": "12 Marina Road"}
    )
    assert patched.status_code == 200
    assert patched.json()["address"] == "12 Marina Road"

    fetched = client.get(f"/api/v1/customers/{created['id']}")
    assert fetched.status_code == 200
    assert fetched.json()["address"] == "12 Marina Road"


def test_customer_search_by_name_and_phone(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_customer(client, "Ada Obi", "+2348011111111")
    make_customer(client, "John Doe", "+2348022222222")
    by_name = client.get("/api/v1/customers", params={"q": "ada"}).json()
    assert by_name["total"] == 1
    assert by_name["items"][0]["full_name"] == "Ada Obi"

    by_phone = client.get("/api/v1/customers", params={"q": "802222"}).json()
    assert by_phone["total"] == 1
    assert by_phone["items"][0]["full_name"] == "John Doe"

    nothing = client.get("/api/v1/customers", params={"q": "zzz"}).json()
    assert nothing["total"] == 0


def test_customer_archive_is_soft_delete(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client)

    resp = client.delete(f"/api/v1/customers/{customer['id']}")
    assert resp.status_code == 200
    assert resp.json()["archived_at"] is not None

    # Hidden from default list, visible with include_archived
    assert client.get("/api/v1/customers").json()["total"] == 0
    assert (
        client.get("/api/v1/customers", params={"include_archived": True}).json()["total"]
        == 1
    )


def test_customer_summary_and_sales_history(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client)

    make_sale(client, quantity="3", price="500", amount_paid="500",
              customer_id=customer["id"])
    make_sale(client, quantity="1", price="200", amount_paid="0",
              customer_id=customer["id"])

    summary = client.get(f"/api/v1/customers/{customer['id']}/summary").json()
    assert summary["sale_count"] == 2
    assert float(summary["total_purchases"]) == 1700.0
    assert float(summary["total_amount_paid"]) == 500.0
    assert float(summary["outstanding_balance"]) == 1200.0
    assert summary["most_recent_purchase"] is not None

    sales = client.get(f"/api/v1/customers/{customer['id']}/sales").json()
    assert sales["total"] == 2
    # 3 x 500 = 1500 with 500 paid -> partially_paid; 1 x 200 unpaid -> unpaid
    assert {s["payment_status"] for s in sales["items"]} == {"partially_paid", "unpaid"}


def test_customer_404_for_unknown_id(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.get("/api/v1/customers/00000000-0000-0000-0000-000000000000")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "not_found"


def test_viewer_cannot_create_or_edit_customers(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "viewer@example.com")
    client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "viewer@example.com", "role": "viewer"},
    )
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    resp = client2.post("/api/v1/customers", json={"full_name": "Nope"})
    assert resp.status_code == 403
    # but reads work
    assert client2.get("/api/v1/customers").status_code == 200


def test_cross_tenant_customer_isolation(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    customer = make_customer(client, "Secret Customer")

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    # Direct id access from another tenant -> 404 (not found in *your* business)
    resp = client2.get(f"/api/v1/customers/{customer['id']}")
    assert resp.status_code == 404
    # Listing never leaks the other tenant's rows
    assert client2.get("/api/v1/customers").json()["total"] == 0
    # And updates/deletes are also 404
    assert (
        client2.patch(f"/api/v1/customers/{customer['id']}",
                      json={"full_name": "Hacked"}).status_code
        == 404
    )
    assert (
        client2.delete(f"/api/v1/customers/{customer['id']}").status_code == 404
    )
    assert (
        client2.get(f"/api/v1/customers/{customer['id']}/summary").status_code == 404
    )
    assert (
        client2.get(f"/api/v1/customers/{customer['id']}/sales").status_code == 404
    )


def test_customer_archive_and_restore(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client, "Ada Obi", "+2348011111111")

    archived = client.delete(f"/api/v1/customers/{customer['id']}")
    assert archived.status_code == 200
    assert archived.json()["archived_at"] is not None

    # Archived customers are hidden from the default list…
    listed = client.get("/api/v1/customers").json()
    assert listed["total"] == 0
    with_archived = client.get("/api/v1/customers?include_archived=true").json()
    assert with_archived["total"] == 1

    restored = client.post(
        f"/api/v1/customers/{customer['id']}", json={"action": "restore"}
    )
    assert restored.status_code == 200, restored.text
    assert restored.json()["archived_at"] is None
    assert client.get("/api/v1/customers").json()["total"] == 1

    # Only the documented action is accepted.
    rejected = client.post(
        f"/api/v1/customers/{customer['id']}", json={"action": "delete"}
    )
    assert rejected.status_code == 422
