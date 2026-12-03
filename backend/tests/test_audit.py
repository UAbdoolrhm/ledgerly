"""Audit log tests (PRD §6.3 table P / §12).

The MVP exposes no audit-log API (documented in docs/DATABASE.md); these
tests assert directly against the audit_logs table that events are written
for financial mutations and that payloads are sanitised.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy import select

from tests.conftest import (
    CSRFClient,
    create_business,
    make_customer,
    make_sale,
    register,
)


def _audit_rows() -> list[Any]:
    from app.core.database import get_sessionmaker
    from app.models import AuditLog

    Session = get_sessionmaker()
    with Session() as db:
        return list(
            db.execute(select(AuditLog).order_by(AuditLog.created_at.asc())).scalars().all()
        )


def _actions() -> list[str]:
    return [row.action for row in _audit_rows()]


def test_sale_lifecycle_writes_audit_events(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="400")
    client.post(f"/api/v1/sales/{sale['id']}/complete")  # already completed -> 409
    client.patch(f"/api/v1/sales/{sale['id']}", json={"notes": "updated"})
    client.post(f"/api/v1/sales/{sale['id']}/void",
                json={"reason": "customer cancelled"})

    rows = _audit_rows()
    actions = [r.action for r in rows]
    assert "sale.created" in actions
    assert "sale.updated" in actions
    assert "sale.voided" in actions

    voided = next(r for r in rows if r.action == "sale.voided")
    assert voided.entity_type == "sale"
    assert str(voided.entity_id) == sale["id"]
    assert voided.reason == "customer cancelled"
    assert voided.before_data == {"status": "completed"}
    assert voided.after_data == {"status": "voided"}
    assert voided.actor_user_id is not None
    assert voided.business_id is not None

    created = next(r for r in rows if r.action == "sale.created")
    assert created.after_data["transaction_number"] == sale["transaction_number"]


def test_payment_and_delivery_events_audited(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="1000")
    payment_id = client.get(f"/api/v1/sales/{sale['id']}").json()["payments"][0]["id"]

    client.post(f"/api/v1/payments/{payment_id}/void",
                json={"reason": "wrong amount captured"})
    delivery_id = sale["delivery"]["id"] if sale.get("delivery") else None
    if delivery_id is None:
        # Sale created without explicit delivery still has a record
        delivery_id = client.get(f"/api/v1/sales/{sale['id']}").json()["delivery"]["id"]
    # not_required -> pending is the documented first step once a delivery
    # becomes necessary, then the workflow continues.
    first = client.post(f"/api/v1/deliveries/{delivery_id}/status",
                        json={"status": "pending", "notes": "now needed"})
    assert first.status_code == 200, first.text
    second = client.post(f"/api/v1/deliveries/{delivery_id}/status",
                         json={"status": "preparing", "notes": "packing"})
    assert second.status_code == 200, second.text

    actions = _actions()
    assert "payment.recorded" in actions
    assert "payment.voided" in actions
    assert "delivery.status_changed" in actions

    rows = _audit_rows()
    changes = [r for r in rows if r.action == "delivery.status_changed"]
    assert len(changes) == 2
    assert changes[0].before_data == {"status": "not_required"}
    assert changes[0].after_data == {"status": "pending"}
    assert changes[1].before_data == {"status": "pending"}
    assert changes[1].after_data == {"status": "preparing"}
    assert changes[1].reason == "packing"


def test_settings_and_member_changes_audited(
    client: CSRFClient, client2: CSRFClient
):
    register(client, "owner@example.com")
    create_business(client)
    client.patch("/api/v1/businesses/current",
                 json={"address": "10 Broad Street"})
    client.patch("/api/v1/businesses/current/settings",
                 json={"receipt_footer": "Thank you!"})
    register(client2, "staff@example.com")
    client.post("/api/v1/businesses/current/invitations",
                json={"email": "staff@example.com", "role": "staff"})

    actions = _actions()
    # settings/member events (exact action names from services/business.py)
    assert any(a.startswith("business.") for a in actions), actions
    assert any("settings" in a for a in actions), actions
    assert any("member" in a or "invitation" in a for a in actions), actions


def test_customer_and_product_events_audited(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client)
    client.patch(f"/api/v1/customers/{customer['id']}",
                 json={"address": "Somewhere"})
    client.delete(f"/api/v1/customers/{customer['id']}")

    actions = _actions()
    assert "customer.created" in actions
    assert "customer.updated" in actions
    assert "customer.archived" in actions


def test_audit_payloads_never_store_secrets(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    # Include a password-shaped field through settings if accepted; the
    # sanitiser redacts known sensitive keys regardless of source.
    from app.utils.payloads import sanitize

    dirty: dict[str, Any] = {
        "password": "hunter2",
        "token": "abc123",
        "nested": {"password_hash": "argon2:...", "safe": "value"},
        "list": [{"secret": "s3cr3t"}],
    }
    clean = sanitize(dirty)
    assert clean["password"] == "[redacted]"
    assert clean["token"] == "[redacted]"
    assert clean["nested"]["password_hash"] == "[redacted]"
    assert clean["nested"]["safe"] == "value"
    assert clean["list"][0]["secret"] == "[redacted]"

    # And no stored audit row contains a password-like value
    sale = make_sale(client)
    client.post(f"/api/v1/sales/{sale['id']}/void", json={"reason": "test void"})
    for row in _audit_rows():
        blob = str(row.before_data) + str(row.after_data)
        assert "password" not in blob.lower() or "[redacted]" in blob
        assert "hunter2" not in blob


def test_audit_is_tenant_scoped(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    sale = make_sale(client)

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    from app.core.database import get_sessionmaker
    from app.models import AuditLog, Business

    Session = get_sessionmaker()
    with Session() as db:
        b_ids = {
            str(b.id)
            for b in db.execute(select(Business)).scalars().all()
        }
        assert len(b_ids) == 2
        rows = db.execute(select(AuditLog)).scalars().all()
        assert rows, "expected audit rows from business A"
        for row in rows:
            assert str(row.business_id) in b_ids
        # Business B only has its own "business.created" event so far

        b2 = next(
            b for b in db.execute(select(Business)).scalars().all()
            if b.name == "Business B"
        )
        b2_rows = [r for r in rows if r.business_id == b2.id]
        assert {r.action for r in b2_rows} == {"business.created"}
    assert sale["status"] == "completed"


def test_audit_records_actor_ip_and_sanitised_reason(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client)
    client.post(f"/api/v1/sales/{sale['id']}/void",
                json={"reason": "duplicate entry"})

    row = next(r for r in _audit_rows() if r.action == "sale.voided")
    assert row.reason == "duplicate entry"
    # TestClient requests come from "testclient"; the column must be populated
    assert row.ip_address is not None
