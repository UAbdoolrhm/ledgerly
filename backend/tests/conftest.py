"""Test fixtures.

Database selection (documented in docs/DATABASE.md):
1. TEST_DATABASE_URL env var wins.
2. Otherwise local PostgreSQL 17 (`ledgerly_test`) is tried first.
3. If Postgres is unreachable, tests fall back to a SQLite file DB.

Run the whole suite with either configuration — Postgres-only behaviour is
avoided in app code (portable types), and every test runs on both.
"""

from __future__ import annotations

import contextlib
import os
import tempfile
import uuid
from typing import Any

import pytest


# ---------------------------------------------------------------------------
# Resolve the test database URL BEFORE importing the app (settings are cached).
# ---------------------------------------------------------------------------
def _resolve_database_url() -> str:
    explicit = os.environ.get("TEST_DATABASE_URL")
    if explicit:
        return explicit
    pg_url = "postgresql+psycopg://ledgerly:change_me_in_dev@localhost:5432/ledgerly_test"
    try:
        from sqlalchemy import create_engine

        eng = create_engine(pg_url, future=True)
        with eng.connect():
            pass
        eng.dispose()
        return pg_url
    except Exception:
        db_path = os.path.join(
            tempfile.gettempdir(), f"ledgerly_test_{uuid.uuid4().hex}.db"
        )
        return f"sqlite+pysqlite:///{db_path}"


TEST_DATABASE_URL = _resolve_database_url()
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("SECRET_KEY", "test_secret_key_not_for_production")

from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.database import get_engine, reset_engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402

reset_engine()  # make sure the engine points at the test DB

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class CSRFClient:
    """TestClient wrapper that auto-attaches the CSRF header."""

    def __init__(self, client: TestClient) -> None:
        self._client = client

    @property
    def raw(self) -> TestClient:
        return self._client

    @property
    def cookies(self):
        return self._client.cookies

    def _csrf(self) -> str | None:
        token = self._client.cookies.get(settings.csrf_cookie_name)
        if not token:
            self._client.get("/api/v1/auth/csrf")
            token = self._client.cookies.get(settings.csrf_cookie_name)
        return token

    def request(self, method: str, url: str, **kwargs: Any):
        headers = dict(kwargs.pop("headers", {}) or {})
        if method.upper() not in SAFE_METHODS:
            token = self._csrf()
            if token:
                headers.setdefault("X-CSRF-Token", token)
        return self._client.request(method, url, headers=headers, **kwargs)

    def get(self, url: str, **kwargs: Any):
        return self.request("GET", url, **kwargs)

    def post(self, url: str, **kwargs: Any):
        return self.request("POST", url, **kwargs)

    def patch(self, url: str, **kwargs: Any):
        return self.request("PATCH", url, **kwargs)

    def delete(self, url: str, **kwargs: Any):
        return self.request("DELETE", url, **kwargs)


@pytest.fixture(scope="session")
def engine():
    eng = get_engine()
    Base.metadata.create_all(eng)
    yield eng
    # Keep the test DB around for inspection; drop on SQLite temp files.
    if TEST_DATABASE_URL.startswith("sqlite"):
        eng.dispose()
        path = TEST_DATABASE_URL.split("///")[-1]
        for suffix in ("", "-wal", "-shm"):
            with contextlib.suppress(OSError):
                os.remove(path + suffix)


def _wipe(eng) -> None:
    from sqlalchemy import delete

    with eng.begin() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(delete(table))


@pytest.fixture(autouse=True)
def clean_tables(engine):
    """Wipe all rows between tests (both dialects) and reset rate limits."""
    from app.middleware.rate_limit import limiter

    _wipe(engine)
    limiter._hits.clear()
    yield
    _wipe(engine)
    limiter._hits.clear()


@pytest.fixture
def client(engine) -> CSRFClient:
    with TestClient(app) as tc:
        yield CSRFClient(tc)


@pytest.fixture
def client2(engine) -> CSRFClient:
    """A separate browser session (different user/cookies)."""
    with TestClient(app) as tc:
        yield CSRFClient(tc)


# ---------------------------------------------------------------------------
# Convenience helpers
# ---------------------------------------------------------------------------

def register(client: CSRFClient, email: str, password: str = "password123",
             name: str = "Test User") -> dict[str, Any]:
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": name, "email": email, "password": password},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def login(client: CSRFClient, email: str, password: str = "password123") -> dict[str, Any]:
    resp = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def create_business(client: CSRFClient, name: str = "Fabrics Ltd") -> dict[str, Any]:
    resp = client.post(
        "/api/v1/businesses",
        json={
            "name": name,
            "business_type": "Retail",
            "currency_code": "NGN",
            "timezone": "Africa/Lagos",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def make_customer(client: CSRFClient, name: str = "Ada Obi",
                  phone: str = "+2348012345678") -> dict[str, Any]:
    resp = client.post(
        "/api/v1/customers", json={"full_name": name, "phone_number": phone}
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def make_product(client: CSRFClient, name: str = "Ankara Fabric",
                 price: str = "1000.00", **extra: Any) -> dict[str, Any]:
    body = {"name": name, "selling_price": price, "unit": "yard"}
    body.update(extra)
    resp = client.post("/api/v1/products", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


def make_sale(client: CSRFClient, *, quantity: str = "2", price: str = "1000.00",
              amount_paid: str = "0", product_id: str | None = None,
              customer_id: str | None = None, discount: str = "0",
              **extra: Any) -> dict[str, Any]:
    item: dict[str, Any] = {"quantity": quantity, "unit_price": price}
    if product_id:
        item["product_id"] = product_id
    else:
        item["product_name"] = "Custom item"
    body: dict[str, Any] = {
        "items": [item],
        "discount_amount": discount,
        "amount_paid": amount_paid,
    }
    if amount_paid not in ("0", "0.00"):
        body["payment_method"] = "cash"
    if customer_id:
        body["customer_id"] = customer_id
    body.update(extra)
    resp = client.post("/api/v1/sales", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


@pytest.fixture
def workspace(client):
    """User + business + customer + product, signed in."""
    user = register(client, "owner@example.com")
    business = create_business(client)
    customer = make_customer(client)
    product = make_product(client)
    return {
        "client": client,
        "user": user,
        "business": business,
        "customer": customer,
        "product": product,
    }
