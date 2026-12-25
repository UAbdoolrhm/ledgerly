"""Frontend/backend contract for creating a sale (contracts/sale-create.json).

The frontend test checks that the form produces `api_payload`; this test
checks the backend accepts exactly that payload, online and through sync,
and applies every field (an order discount was once silently dropped
because the two sides used different field names).
"""

from __future__ import annotations

import copy
import json
from decimal import Decimal
from pathlib import Path
from typing import Any

from tests.conftest import CSRFClient, create_business, register

CONTRACT = json.loads(
    (Path(__file__).resolve().parents[2] / "contracts" / "sale-create.json").read_text(
        encoding="utf-8"
    )
)


def _assert_totals(sale: dict[str, Any]) -> None:
    for field, expected in CONTRACT["expected_totals"].items():
        actual = sale[field]
        if field == "payment_status":
            assert actual == expected
        else:
            assert Decimal(str(actual)) == Decimal(expected), field


def test_online_create_applies_every_contract_field(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    payload = copy.deepcopy(CONTRACT["api_payload"])

    resp = client.post(
        "/api/v1/sales", json=payload, headers={"Idempotency-Key": payload["idempotency_key"]}
    )
    assert resp.status_code == 201, resp.text
    sale = client.get(f"/api/v1/sales/{resp.json()['id']}").json()
    _assert_totals(sale)
    assert sale["delivery"]["address_snapshot"] == payload["delivery_address"]
    assert sale["delivery"]["expected_delivery_at"].startswith("2026-12-20")


def test_sync_push_accepts_the_queued_contract_payload(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    payload = copy.deepcopy(CONTRACT["api_payload"])

    op = {
        "idempotency_key": payload["idempotency_key"],
        "operation_type": "sale.create",
        "entity_type": "sale",
        "entity_id": "7f3a9c2e-1b4d-4e8f-9a6b-2c5d8e1f0a3b",  # client-side local id
        "payload": payload,
        "created_at": "2026-12-16T10:00:00Z",
    }
    resp = client.post("/api/v1/sync/push", json={"operations": [op]})
    assert resp.status_code == 200, resp.text
    result = resp.json()["results"][0]
    assert result["status"] == "applied", result
    _assert_totals(client.get(f"/api/v1/sales/{result['entity_id']}").json())

    # Retrying the same entry (e.g. after an interrupted sync) never duplicates it.
    replay = client.post("/api/v1/sync/push", json={"operations": [op]}).json()
    assert replay["results"][0]["status"] == "duplicate"
    assert client.get("/api/v1/sales").json()["total"] == 1


def test_unknown_sale_fields_are_rejected(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    payload = copy.deepcopy(CONTRACT["api_payload"])
    payload["order_discount"] = payload.pop("discount_amount")

    resp = client.post("/api/v1/sales", json=payload)
    assert resp.status_code == 422


def test_status_vocabulary_matches_the_contract():
    from app.schemas.delivery import DELIVERY_STATUSES
    from app.schemas.payment import PAYMENT_RECORD_STATUSES
    from app.schemas.sale import PAYMENT_STATUSES, SALE_STATUSES

    statuses = json.loads(
        (Path(__file__).resolve().parents[2] / "contracts" / "statuses.json").read_text(
            encoding="utf-8"
        )
    )
    assert set(statuses["payment_status"]) == PAYMENT_STATUSES
    assert set(statuses["sale_status"]) == SALE_STATUSES
    assert set(statuses["payment_record_status"]) == PAYMENT_RECORD_STATUSES
    assert set(statuses["delivery_status"]) == set(DELIVERY_STATUSES)
