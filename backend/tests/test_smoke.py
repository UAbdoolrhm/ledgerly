"""Smoke tests: health endpoints and error envelope."""

from tests.conftest import CSRFClient


def test_health(client: CSRFClient):
    resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_health_ready(client: CSRFClient):
    resp = client.get("/health/ready")
    assert resp.status_code == 200
    assert resp.json()["database"] == "up"


def test_unknown_route_returns_error_envelope(client: CSRFClient):
    resp = client.get("/api/v1/does-not-exist")
    assert resp.status_code == 404
    body = resp.json()
    assert body["error"]["code"] == "not_found"
    assert "Traceback" not in resp.text


def test_validation_error_envelope(client: CSRFClient):
    resp = client.post("/api/v1/auth/register", json={"full_name": "x"})
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "validation_error"
    assert isinstance(body["error"]["details"], list)


def test_csrf_required_for_state_changing(client: CSRFClient):
    # No CSRF cookie/header at all -> rejected with the documented envelope.
    raw = client.raw
    resp = raw.post("/api/v1/auth/login", json={"email": "a@b.co", "password": "x"})
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "csrf_failed"
