"""Authentication tests (PRD §12.1)."""

from __future__ import annotations

from tests.conftest import CSRFClient, login, register


def test_change_password(client: CSRFClient):
    register(client, "cp@example.com")
    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "password123", "new_password": "brandnewpass42"},
    )
    assert resp.status_code == 200, resp.text

    old = client.post(
        "/api/v1/auth/login",
        json={"email": "cp@example.com", "password": "password123"},
    )
    assert old.status_code == 401
    new = client.post(
        "/api/v1/auth/login",
        json={"email": "cp@example.com", "password": "brandnewpass42"},
    )
    assert new.status_code == 200, new.text


def test_change_password_wrong_current(client: CSRFClient):
    register(client, "cp2@example.com")
    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "not-my-password", "new_password": "brandnewpass42"},
    )
    assert resp.status_code == 422
    assert "wrong_password" in resp.text


def test_change_password_requires_session(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "whatever1", "new_password": "brandnewpass42"},
    )
    assert resp.status_code == 401


def test_change_password_rejects_unchanged(client: CSRFClient):
    register(client, "cp3@example.com")
    resp = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "password123", "new_password": "password123"},
    )
    assert resp.status_code == 422
    assert "password_unchanged" in resp.text


def test_update_profile(client: CSRFClient):
    register(client, "profile@example.com")
    resp = client.patch(
        "/api/v1/auth/profile",
        json={"full_name": "Ada Updated", "phone_number": "+2348000000001"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["full_name"] == "Ada Updated"
    assert body["phone_number"] == "+2348000000001"

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["full_name"] == "Ada Updated"


def test_update_profile_rejects_short_name(client: CSRFClient):
    register(client, "profile2@example.com")
    resp = client.patch("/api/v1/auth/profile", json={"full_name": "A"})
    assert resp.status_code == 422


def test_register_and_me(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ada Obi", "email": "ada@example.com", "password": "password123"},
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["email"] == "ada@example.com"
    # Session cookie must be httpOnly (never readable by JS).
    set_cookie_headers = [
        v for k, v in resp.headers.multi_items() if k.lower() == "set-cookie"
    ]
    session_headers = [h for h in set_cookie_headers if "ledgerly_session=" in h]
    assert session_headers, set_cookie_headers
    assert any("HttpOnly" in h for h in session_headers)

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    body = me.json()
    assert body["user"]["full_name"] == "Ada Obi"
    assert body["businesses"] == []


def test_register_duplicate_email_conflict(client: CSRFClient):
    register(client, "dup@example.com")
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Other", "email": "dup@example.com", "password": "password123"},
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "email_taken"


def test_register_rejects_short_password(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Ada", "email": "short@example.com", "password": "short"},
    )
    assert resp.status_code == 422


def test_login_success_and_failure(client: CSRFClient):
    register(client, "me@example.com", password="password123")

    bad = client.post(
        "/api/v1/auth/login", json={"email": "me@example.com", "password": "wrongpass1"}
    )
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "invalid_credentials"

    ok = login(client, "me@example.com")
    assert ok["user"]["email"] == "me@example.com"


def test_login_unknown_user_same_error(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/login", json={"email": "ghost@example.com", "password": "password123"}
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "invalid_credentials"


def test_logout_clears_session(client: CSRFClient):
    register(client, "out@example.com")
    assert client.get("/api/v1/auth/me").status_code == 200
    client.post("/api/v1/auth/logout")
    # TestClient drops deleted cookies
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 401


def test_me_requires_auth(client: CSRFClient):
    resp = client.get("/api/v1/auth/me")
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "unauthorized"


def test_refresh_rotates_session(client: CSRFClient):
    register(client, "refresh@example.com")
    first = client.cookies.get("ledgerly_session")
    resp = client.post("/api/v1/auth/refresh")
    assert resp.status_code == 200
    second = client.cookies.get("ledgerly_session")
    assert first != second
    assert client.get("/api/v1/auth/me").status_code == 200


def test_forgot_and_reset_password(client: CSRFClient):
    register(client, "reset@example.com", password="oldpassword1")

    forgot = client.post(
        "/api/v1/auth/forgot-password", json={"email": "reset@example.com"}
    )
    assert forgot.status_code == 200
    # Non-production environments expose the token for testing.
    token = forgot.json().get("dev_reset_token")
    assert token

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": token, "new_password": "newpassword99"},
    )
    assert reset.status_code == 200

    # Old password no longer works, new one does.
    old = client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "oldpassword1"},
    )
    assert old.status_code == 401
    new = client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "newpassword99"},
    )
    assert new.status_code == 200


def test_forgot_password_unknown_email_is_generic(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/forgot-password", json={"email": "nobody@example.com"}
    )
    assert resp.status_code == 200
    assert "dev_reset_token" not in resp.json()


def test_reset_with_bad_token_rejected(client: CSRFClient):
    resp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": "a" * 40, "new_password": "newpassword99"},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "invalid_reset_token"


def test_auth_rate_limit(client: CSRFClient):
    """21st failed login within the window returns 429 with Retry-After."""
    payload = {"email": "rate@example.com", "password": "wrongpass1"}
    statuses = []
    for _ in range(21):
        resp = client.post("/api/v1/auth/login", json=payload)
        statuses.append(resp.status_code)
    assert statuses[19] == 401  # still within limit
    assert statuses[20] == 429
    assert resp.json()["error"]["code"] == "rate_limited"
    assert resp.headers.get("Retry-After")


def test_state_change_without_csrf_header_rejected(client: CSRFClient):
    register(client, "csrf@example.com")
    raw = client.raw
    resp = raw.patch(
        "/api/v1/businesses/current",
        json={"name": "Hacked"},
        headers={"X-CSRF-Token": "wrong-token-value"},
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "csrf_failed"


def test_password_not_leaked_in_responses(client: CSRFClient):
    data = register(client, "leak@example.com")
    assert "password" not in str(data).lower()
    assert "password_hash" not in str(data)
    me = client.get("/api/v1/auth/me").text
    assert "password_hash" not in me
