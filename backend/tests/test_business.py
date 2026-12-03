"""Business, membership, settings and role-permission tests (PRD §12.1)."""

from __future__ import annotations

from tests.conftest import (
    CSRFClient,
    create_business,
    register,
)


def _add_member(owner_client: CSRFClient, member_email: str, role: str) -> None:
    resp = owner_client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": member_email, "role": role},
    )
    assert resp.status_code == 201, resp.text


def test_create_business_creates_owner_membership_and_settings(client: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client, "Ankara Stores")
    assert business["name"] == "Ankara Stores"
    assert business["currency_code"] == "NGN"

    members = client.get("/api/v1/businesses/current/members").json()["items"]
    assert len(members) == 1
    assert members[0]["role"] == "owner"
    assert members[0]["status"] == "active"

    settings = client.get("/api/v1/businesses/current/settings")
    assert settings.status_code == 200
    body = settings.json()
    assert body["receipt_show_logo"] is True
    assert body["low_stock_alert_enabled"] is False
    assert body["notification_preferences"] == {}


def test_list_businesses(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "First")
    create_business(client, "Second")
    items = client.get("/api/v1/businesses").json()["items"]
    assert len(items) == 2
    assert {i["name"] for i in items} == {"First", "Second"}
    assert all(i["role"] == "owner" for i in items)


def test_current_business_requires_membership(client: CSRFClient):
    register(client, "lonely@example.com")
    resp = client.get("/api/v1/businesses/current")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "no_business"


def test_patch_business_by_owner(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.patch(
        "/api/v1/businesses/current",
        json={"name": "Renamed Stores", "timezone": "Africa/Accra"},
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "Renamed Stores"
    assert resp.json()["timezone"] == "Africa/Accra"


def test_patch_business_invalid_timezone(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.patch("/api/v1/businesses/current", json={"timezone": "Mars/Olympus"})
    assert resp.status_code == 422
    body = resp.json()
    assert body["error"]["code"] == "invalid_timezone"
    assert "timezone" in body["error"]["message"].lower()


def test_staff_cannot_patch_business(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "staff@example.com")
    _add_member(client, "staff@example.com", "staff")

    client2.post(  # activate the shared business
        f"/api/v1/businesses/{business['id']}/activate"
    )
    resp = client2.patch("/api/v1/businesses/current", json={"name": "Nope"})
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "forbidden"


def test_settings_patch_and_audit(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.patch(
        "/api/v1/businesses/current/settings",
        json={"receipt_footer": "Thank you!", "default_payment_method": "cash"},
    )
    assert resp.status_code == 200
    assert resp.json()["receipt_footer"] == "Thank you!"

    from app.core.database import get_sessionmaker
    from app.models import AuditLog

    db = get_sessionmaker()()
    log = db.query(AuditLog).filter(
        AuditLog.action == "business_settings.updated"
    ).one()
    assert log.after_data["receipt_footer"] == "Thank you!"
    assert log.actor_user_id is not None
    db.close()


def test_settings_only_admin_and_owner(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "viewer@example.com")
    _add_member(client, "viewer@example.com", "viewer")
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    resp = client2.patch(
        "/api/v1/businesses/current/settings", json={"receipt_footer": "x"}
    )
    assert resp.status_code == 403


def test_members_list_permissions(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "staff@example.com")
    _add_member(client, "staff@example.com", "staff")
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    assert client2.get("/api/v1/businesses/current/members").status_code == 403
    assert client.get("/api/v1/businesses/current/members").status_code == 200


def test_invite_existing_user(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    register(client2, "newbie@example.com")
    resp = client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "newbie@example.com", "role": "staff"},
    )
    assert resp.status_code == 201

    # Duplicate invite is a conflict.
    again = client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "newbie@example.com", "role": "staff"},
    )
    assert again.status_code == 409


def test_invite_unknown_user_404(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "ghost@example.com", "role": "staff"},
    )
    assert resp.status_code == 404


def test_invite_owner_role_rejected(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    register(client2, "x@example.com")
    resp = client.post(
        "/api/v1/businesses/current/invitations",
        json={"email": "x@example.com", "role": "owner"},
    )
    assert resp.status_code == 422


def test_activate_business_membership_verified(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "intruder@example.com")
    resp = client2.post(f"/api/v1/businesses/{business['id']}/activate")
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "not_a_member"


def test_x_business_id_header_verified(
    client: CSRFClient, client2: CSRFClient
):
    """A client-supplied business id is only a hint — membership is checked."""
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "intruder@example.com")

    resp = client2.get(
        "/api/v1/businesses/current", headers={"X-Business-Id": business["id"]}
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "not_a_member"


def test_role_permissions_on_business_reads(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    business = create_business(client)
    register(client2, "staff@example.com")
    _add_member(client, "staff@example.com", "staff")
    client2.post(f"/api/v1/businesses/{business['id']}/activate")

    # Staff can read current business...
    assert client2.get("/api/v1/businesses/current").status_code == 200
    # ...but not update it.
    assert (
        client2.patch("/api/v1/businesses/current", json={"name": "Nope"}).status_code
        == 403
    )


def test_multiple_businesses_are_isolated_by_cookie(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    biz_a = create_business(client, "Business A")
    register(client2, "other@example.com")
    biz_b = create_business(client2, "Business B")

    # client2 must not see business A via the activate endpoint (not a member)
    assert (
        client2.post(f"/api/v1/businesses/{biz_a['id']}/activate").status_code == 403
    )
    # and client's active business stays B for its own session
    assert client.get("/api/v1/businesses/current").json()["id"] == biz_a["id"]
    assert client2.get("/api/v1/businesses/current").json()["id"] == biz_b["id"]
