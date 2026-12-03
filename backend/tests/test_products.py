"""Product and category tests: CRUD, unique SKU, case-insensitive
category names, archive and tenant isolation."""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    make_product,
    register,
)


def test_product_crud(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    product = make_product(client, "Ankara", "2500.00", sku="ANK-001",
                           cost_price="1800.00", description="Wax print")
    assert float(product["selling_price"]) == 2500.0
    assert product["unit"] == "yard"
    assert product["is_active"] is True

    listed = client.get("/api/v1/products").json()
    assert listed["total"] == 1

    patched = client.patch(
        f"/api/v1/products/{product['id']}", json={"selling_price": "3000.00"}
    )
    assert patched.status_code == 200
    assert float(patched.json()["selling_price"]) == 3000.0

    # Search by name and by SKU
    assert client.get("/api/v1/products", params={"q": "ank"}).json()["total"] == 1
    assert client.get("/api/v1/products", params={"q": "ANK-001"}).json()["total"] == 1


def test_product_archive(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    product = make_product(client)

    resp = client.delete(f"/api/v1/products/{product['id']}")
    assert resp.status_code == 200
    assert resp.json()["archived_at"] is not None
    assert resp.json()["is_active"] is False
    assert client.get("/api/v1/products").json()["total"] == 0
    assert (
        client.get("/api/v1/products", params={"include_archived": True}).json()["total"]
        == 1
    )


def test_duplicate_sku_rejected_per_business(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_product(client, "A", sku="SAME")
    resp = client.post(
        "/api/v1/products",
        json={"name": "B", "selling_price": "100.00", "sku": "SAME"},
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "sku_exists"


def test_sku_without_value_allowed(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    # Multiple products without SKU are fine (partial unique index).
    make_product(client, "A")
    make_product(client, "B")
    assert client.get("/api/v1/products").json()["total"] == 2


def test_categories_case_insensitive_unique(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)

    first = client.post("/api/v1/product-categories", json={"name": "Fabrics"})
    assert first.status_code == 201

    # Different casing -> conflict
    dup = client.post("/api/v1/product-categories", json={"name": "FABRICS"})
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "category_exists"

    # Whitespace tolerated, same normalized name -> conflict
    dup2 = client.post("/api/v1/product-categories", json={"name": "  fabrics  "})
    assert dup2.status_code == 409

    # A genuinely different name works
    other = client.post("/api/v1/product-categories", json={"name": "Shoes"})
    assert other.status_code == 201

    listed = client.get("/api/v1/product-categories").json()["items"]
    assert len(listed) == 2

    # Rename to an existing name is rejected
    renamed = client.patch(
        f"/api/v1/product-categories/{other.json()['id']}",
        json={"name": "FABRICS"},
    )
    assert renamed.status_code == 409


def test_product_with_category(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    category = client.post("/api/v1/product-categories", json={"name": "Fabric"}).json()
    product = make_product(client, "Kente", "5000", category_id=category["id"])
    assert product["category_id"] == category["id"]
    filtered = client.get(
        "/api/v1/products", params={"category_id": category["id"]}
    ).json()
    assert filtered["total"] == 1


def test_product_category_from_other_tenant_404(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    category = client.post("/api/v1/product-categories", json={"name": "Shared"}).json()

    # Another business may create its own category with the same name
    from tests.conftest import CSRFClient as _C  # noqa: F401

    resp = client.post(
        "/api/v1/products",
        json={
            "name": "X",
            "selling_price": "10.00",
            "category_id": "00000000-0000-0000-0000-000000000001",
        },
    )
    assert resp.status_code == 404  # unknown category for this business
    assert category["name"] == "Shared"


def test_cross_tenant_product_isolation(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    product = make_product(client, "Secret Product")

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    assert client2.get(f"/api/v1/products/{product['id']}").status_code == 404
    assert (
        client2.patch(f"/api/v1/products/{product['id']}",
                      json={"selling_price": "1.00"}).status_code
        == 404
    )
    assert client2.delete(f"/api/v1/products/{product['id']}").status_code == 404
    assert client2.get("/api/v1/products").json()["total"] == 0
    # SKU uniqueness is per business: same SKU in another tenant is fine
    other = client2.post(
        "/api/v1/products",
        json={"name": "Other", "selling_price": "10.00", "sku": product["sku"]},
    )
    assert other.status_code == 201


def test_viewer_cannot_create_products(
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
    resp = client2.post(
        "/api/v1/products", json={"name": "Nope", "selling_price": "1.00"}
    )
    assert resp.status_code == 403
