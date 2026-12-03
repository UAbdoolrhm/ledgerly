"""Cross-tenant isolation matrix (PRD §6.2 / §12.1).

Two rules, checked for every major resource:
1. A client-supplied business hint (X-Business-Id / ledgerly_business cookie)
   for a business you don't belong to -> 403 not_a_member.
2. Direct access to another tenant's entity id -> 404 (never 403, so ids
   don't leak), and list endpoints never mix tenants.
"""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    make_customer,
    make_product,
    make_sale,
    register,
)

UNKNOWN_ID = "00000000-0000-0000-0000-000000000000"


def _two_tenants(client: CSRFClient, client2: CSRFClient) -> dict[str, dict]:
    """Tenant A with full data; tenant B fresh. Returns A's entity ids."""
    register(client, "owner@example.com")
    biz_a = create_business(client, "Tenant A Ltd")
    customer = make_customer(client, "A Customer")
    product = make_product(client, "A Product", "250.00")
    sale = make_sale(client, quantity="2", price="250", amount_paid="100",
                     product_id=product["id"], customer_id=customer["id"],
                     delivery_required=True, delivery_address="A Road 1",
                     delivery_recipient_name="A Customer")
    sale_detail = client.get(f"/api/v1/sales/{sale['id']}").json()

    register(client2, "other@example.com")
    biz_b = create_business(client2, "Tenant B Ltd")

    return {
        "biz_a": biz_a,
        "biz_b": biz_b,
        "customer": customer,
        "product": product,
        "sale": sale,
        "sale_detail": sale_detail,
        "payment_id": sale_detail["payments"][0]["id"],
        "delivery_id": sale_detail["delivery"]["id"],
    }


def test_foreign_business_hint_is_403(client: CSRFClient, client2: CSRFClient):
    ids = _two_tenants(client, client2)

    # client2 sends Tenant A's id as the active-business hint.
    for path in (
        "/api/v1/businesses/current",
        "/api/v1/customers",
        "/api/v1/products",
        "/api/v1/sales",
        "/api/v1/payments",
        "/api/v1/deliveries",
        "/api/v1/reports/overview",
        "/api/v1/sync/status",
    ):
        resp = client2.get(path, headers={"X-Business-Id": ids["biz_a"]["id"]})
        assert resp.status_code == 403, (path, resp.status_code)
        assert resp.json()["error"]["code"] == "not_a_member", path

    # Same via the cookie hint (set directly to bypass activate's check).
    client2.raw.cookies.set("ledgerly_business", ids["biz_a"]["id"])
    resp = client2.get("/api/v1/customers")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "not_a_member"
    # The client fixture is discarded after the test; no cleanup needed.


def test_direct_ids_from_other_tenant_are_404(
    client: CSRFClient, client2: CSRFClient
):
    ids = _two_tenants(client, client2)

    # Reads
    assert client2.get(f"/api/v1/customers/{ids['customer']['id']}").status_code == 404
    assert client2.get(f"/api/v1/products/{ids['product']['id']}").status_code == 404
    assert client2.get(f"/api/v1/sales/{ids['sale']['id']}").status_code == 404
    assert (
        client2.get(f"/api/v1/sales/{ids['sale']['id']}/receipt").status_code == 404
    )
    assert (
        client2.get(f"/api/v1/sales/{ids['sale']['id']}/payments").status_code == 404
    )
    assert (
        client2.get(f"/api/v1/deliveries/{ids['delivery_id']}").status_code == 404
    )
    assert (
        client2.get(
            f"/api/v1/deliveries/{ids['delivery_id']}/history"
        ).status_code
        == 404
    )
    assert (
        client2.get(
            f"/api/v1/customers/{ids['customer']['id']}/summary"
        ).status_code
        == 404
    )
    assert (
        client2.get(
            f"/api/v1/customers/{ids['customer']['id']}/sales"
        ).status_code
        == 404
    )

    # Writes
    assert (
        client2.patch(
            f"/api/v1/customers/{ids['customer']['id']}",
            json={"full_name": "Hijacked"},
        ).status_code
        == 404
    )
    assert (
        client2.delete(f"/api/v1/customers/{ids['customer']['id']}").status_code
        == 404
    )
    assert (
        client2.patch(
            f"/api/v1/products/{ids['product']['id']}",
            json={"selling_price": "1.00"},
        ).status_code
        == 404
    )
    assert (
        client2.delete(f"/api/v1/products/{ids['product']['id']}").status_code
        == 404
    )
    assert (
        client2.patch(
            f"/api/v1/sales/{ids['sale']['id']}", json={"notes": "mine now"}
        ).status_code
        == 404
    )
    assert (
        client2.post(
            f"/api/v1/sales/{ids['sale']['id']}/void",
            json={"reason": "cross tenant void"},
        ).status_code
        == 404
    )
    assert (
        client2.post(
            f"/api/v1/sales/{ids['sale']['id']}/payments",
            json={"amount": "1.00", "payment_method": "cash"},
        ).status_code
        == 404
    )
    assert (
        client2.post(
            f"/api/v1/payments/{ids['payment_id']}/void",
            json={"reason": "cross tenant void"},
        ).status_code
        == 404
    )
    assert (
        client2.post(
            f"/api/v1/deliveries/{ids['delivery_id']}/status",
            json={"status": "cancelled"},
        ).status_code
        == 404
    )
    assert (
        client2.patch(
            f"/api/v1/deliveries/{ids['delivery_id']}", json={"notes": "x"}
        ).status_code
        == 404
    )


def test_cross_tenant_references_rejected_on_create(
    client: CSRFClient, client2: CSRFClient
):
    ids = _two_tenants(client, client2)

    # Sale referencing tenant A's customer
    resp = client2.post(
        "/api/v1/sales",
        json={
            "customer_id": ids["customer"]["id"],
            "items": [{"product_name": "X", "quantity": "1",
                       "unit_price": "10.00"}],
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "customer_not_found"

    # Sale referencing tenant A's product
    resp = client2.post(
        "/api/v1/sales",
        json={
            "items": [{"product_id": ids["product"]["id"], "quantity": "1"}],
        },
    )
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "product_not_found"

    # Patching a sale to tenant A's customer
    own_sale = make_sale(client2, quantity="1", price="10")
    resp = client2.patch(
        f"/api/v1/sales/{own_sale['id']}",
        json={"customer_id": ids["customer"]["id"]},
    )
    assert resp.status_code == 404

    # Category reference from another tenant
    resp = client2.post(
        "/api/v1/products",
        json={"name": "X", "selling_price": "10.00",
              "category_id": UNKNOWN_ID},
    )
    assert resp.status_code == 404


def test_list_endpoints_never_mix_tenants(
    client: CSRFClient, client2: CSRFClient
):
    ids = _two_tenants(client, client2)

    # Tenant B's lists are empty even though tenant A has data
    for path in ("/api/v1/customers", "/api/v1/products", "/api/v1/sales",
                 "/api/v1/payments", "/api/v1/deliveries"):
        body = client2.get(path).json()
        assert body["total"] == 0, path
        assert body["items"] == [], path

    # ...and tenant A still sees exactly its own data
    assert client.get("/api/v1/customers").json()["total"] == 1
    assert client.get("/api/v1/sales").json()["total"] == 1
    assert client.get("/api/v1/deliveries").json()["total"] == 1

    # Business listing only shows your own memberships
    a_biz = client.get("/api/v1/businesses").json()["items"]
    b_biz = client2.get("/api/v1/businesses").json()["items"]
    assert [b["id"] for b in a_biz] == [ids["biz_a"]["id"]]
    assert [b["id"] for b in b_biz] == [ids["biz_b"]["id"]]

    # Members are per business
    a_members = client.get("/api/v1/businesses/current/members").json()["items"]
    b_members = client2.get("/api/v1/businesses/current/members").json()["items"]
    assert len(a_members) == 1 and len(b_members) == 1
    assert a_members[0]["user_id"] != b_members[0]["user_id"]

    # Settings are per business
    client.patch("/api/v1/businesses/current/settings",
                 json={"receipt_footer": "A's footer"})
    assert (
        client2.get("/api/v1/businesses/current/settings").json()[
            "receipt_footer"
        ]
        != "A's footer"
    )


def test_activate_requires_membership(client: CSRFClient, client2: CSRFClient):
    ids = _two_tenants(client, client2)

    # Unknown business id -> same response as a foreign one: membership is
    # checked before existence, so ids cannot be probed for existence.
    resp = client2.post(f"/api/v1/businesses/{UNKNOWN_ID}/activate")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "not_a_member"

    # Existing business you don't belong to -> 403 not_a_member
    resp = client2.post(f"/api/v1/businesses/{ids['biz_a']['id']}/activate")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "not_a_member"

    # Your own business activates fine
    ok = client2.post(f"/api/v1/businesses/{ids['biz_b']['id']}/activate")
    assert ok.status_code == 200
    assert ok.json()["role"] == "owner"


def test_unauthenticated_access_is_401_everywhere():
    from fastapi.testclient import TestClient

    from app.main import app

    paths = (
        "/api/v1/businesses/current",
        "/api/v1/customers",
        "/api/v1/products",
        "/api/v1/sales",
        "/api/v1/payments",
        "/api/v1/deliveries",
        "/api/v1/reports/overview",
        "/api/v1/reports/export?report=sales",
        "/api/v1/sync/status",
        "/api/v1/sync/pull",
        f"/api/v1/sales/{UNKNOWN_ID}",
        f"/api/v1/customers/{UNKNOWN_ID}",
    )
    with TestClient(app) as anon:
        for path in paths:
            assert anon.get(path).status_code == 401, path
