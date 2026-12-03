"""Report tests per PRD §11: overview, sales/payments/debts/products/
customers/deliveries, business-local dates, CSV export and auth."""

from __future__ import annotations

from datetime import date, timedelta

from tests.conftest import (
    CSRFClient,
    create_business,
    make_customer,
    make_product,
    make_sale,
    register,
)


def test_overview_dashboard_numbers(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client)

    make_sale(client, quantity="2", price="1000", amount_paid="500",
              customer_id=customer["id"])
    make_sale(client, quantity="1", price="500", amount_paid="500")

    resp = client.get("/api/v1/reports/overview")
    assert resp.status_code == 200
    body = resp.json()
    assert body["currency_code"] == "NGN"
    assert float(body["sales_today"]) == 2500.0
    assert float(body["payments_today"]) == 1000.0
    assert float(body["outstanding_balance"]) == 1500.0
    assert body["transaction_count_today"] == 2
    assert body["pending_deliveries"] == 0
    assert len(body["trend"]) == 7
    assert body["trend"][-1]["date"] == body["local_date"]
    assert float(body["trend"][-1]["sales_total"]) == 2500.0
    assert len(body["recent_sales"]) == 2
    # One sale still has a balance
    assert len(body["recent_pending_payments"]) == 1
    # Empty business renders zeroed overview (second client not needed)


def test_sales_report_gross_and_counts(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_sale(client, quantity="1", price="1000", amount_paid="1000")
    make_sale(client, quantity="3", price="200", discount="100")

    today = date.today().isoformat()
    resp = client.get(
        "/api/v1/reports/sales",
        params={"grain": "day", "date_from": today, "date_to": today},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["grain"] == "day"
    assert len(body["rows"]) == 1
    row = body["rows"][0]
    assert row["transaction_count"] == 2
    # 1000 + (600 - 100)
    assert float(row["gross_sales"]) == 1500.0
    assert float(body["totals"]["gross_sales"]) == 1500.0
    assert float(body["totals"]["average_sale"]) == 750.0

    # Invalid grain -> 422
    bad = client.get("/api/v1/reports/sales", params={"grain": "fortnight"})
    assert bad.status_code == 422
    # Invalid date -> 422 invalid_date
    bad_date = client.get("/api/v1/reports/sales", params={"date_from": "nope"})
    assert bad_date.status_code == 422
    assert bad_date.json()["error"]["code"] == "invalid_date"


def test_payments_report_counts_recorded_only(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    sale = make_sale(client, quantity="1", price="1000", amount_paid="400")
    client.post(
        f"/api/v1/sales/{sale['id']}/payments",
        json={"amount": "300.00", "payment_method": "cash"},
    )
    # Void the 300 payment; it must not count towards payments received
    # (400 initial + 300 - voided 300 = 400 received)
    payments = client.get("/api/v1/payments").json()["items"]
    voided_id = next(
        p["id"] for p in payments if float(p["amount"]) == 300.0
    )
    client.post(
        f"/api/v1/payments/{voided_id}/void",
        json={"reason": "erroneous capture"},
    )

    today = date.today().isoformat()
    resp = client.get(
        "/api/v1/reports/payments",
        params={"date_from": today, "date_to": today},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert float(body["totals"]["payments_received"]) == 400.0
    assert body["totals"]["transaction_count"] == 1


def test_debts_report_lists_open_balances(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    customer = make_customer(client, "Debtor Ltd")
    make_sale(client, quantity="1", price="2000", amount_paid="500",
              customer_id=customer["id"])
    make_sale(client, quantity="1", price="800", amount_paid="800")  # settled

    resp = client.get("/api/v1/reports/debts")
    assert resp.status_code == 200
    body = resp.json()
    assert body["sale_count"] == 1
    assert float(body["total_outstanding"]) == 1500.0
    assert body["rows"][0]["customer_name"] == "Debtor Ltd"
    assert float(body["rows"][0]["balance"]) == 1500.0


def test_products_report_aggregates_revenue(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    product = make_product(client, "Ankara", "500.00")
    make_sale(client, quantity="2", price="500", product_id=product["id"])
    make_sale(client, quantity="3", price="500", product_id=product["id"])
    make_sale(client, quantity="1", price="999", amount_paid="999")  # custom item

    resp = client.get("/api/v1/reports/products")
    assert resp.status_code == 200
    body = resp.json()
    rows = {r["product_name"]: r for r in body["rows"]}
    assert rows["Ankara"]["quantity_sold"] == "5.000"
    assert float(rows["Ankara"]["revenue"]) == 2500.0
    assert rows["Ankara"]["sale_count"] == 2
    assert float(body["total_revenue"]) == 3499.0


def test_customers_report_ranks_by_purchases(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    big = make_customer(client, "Big Spender")
    small = make_customer(client, "Small Fry")
    make_sale(client, quantity="1", price="5000", amount_paid="4000",
              customer_id=big["id"])
    make_sale(client, quantity="1", price="500", amount_paid="500",
              customer_id=small["id"])

    resp = client.get("/api/v1/reports/customers")
    assert resp.status_code == 200
    body = resp.json()
    assert body["rows"][0]["customer_name"] == "Big Spender"
    assert float(body["rows"][0]["outstanding_balance"]) == 1000.0
    assert float(body["total_outstanding"]) == 1000.0


def test_deliveries_report_counts_by_status(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    resp = client.post(
        "/api/v1/sales",
        json={
            "items": [{"product_name": "X", "quantity": "1",
                       "unit_price": "10.00"}],
            "delivery_required": True,
            "delivery_address": "1 Road",
        },
    )
    delivery_id = resp.json()["delivery"]["id"]
    client.post(f"/api/v1/deliveries/{delivery_id}/status",
                json={"status": "dispatched"})
    make_sale(client)  # not_required delivery

    body = client.get("/api/v1/reports/deliveries").json()
    assert body["total"] == 2
    assert body["pending"] == 1  # pending/preparing/dispatched
    assert body["counts_by_status"]["dispatched"] == 1
    assert body["counts_by_status"]["not_required"] == 1
    assert body["delivered"] == 0


def test_reports_scope_to_business_local_dates(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    today = date.today()
    # A sale tomorrow must not appear in today's window
    make_sale(client, quantity="1", price="1000",
              sale_date=(today + timedelta(days=1)).isoformat())
    make_sale(client, quantity="1", price="200")

    resp = client.get(
        "/api/v1/reports/sales",
        params={"date_from": today.isoformat(), "date_to": today.isoformat()},
    )
    body = resp.json()
    assert body["totals"]["transaction_count"] == 1
    assert float(body["totals"]["gross_sales"]) == 200.0


def test_csv_export_streams_and_requires_auth(client: CSRFClient):
    register(client, "owner@example.com")
    create_business(client)
    make_sale(client, quantity="1", price="1000", amount_paid="1000")

    resp = client.get("/api/v1/reports/export", params={"report": "sales"})
    assert resp.status_code == 200
    assert "text/csv" in resp.headers["content-type"]
    assert "attachment" in resp.headers["content-disposition"]
    lines = resp.text.strip().splitlines()
    assert lines[0] == (
        "period,transaction_count,gross_sales,average_sale,currency_code"
    )
    assert len(lines) >= 2
    assert lines[1].split(",")[1] == "1"
    assert "NGN" in lines[1]

    # Every report type exports
    for name in ("payments", "debts", "products", "customers", "deliveries"):
        r = client.get("/api/v1/reports/export", params={"report": name})
        assert r.status_code == 200, name
        assert "text/csv" in r.headers["content-type"]

    # Unknown report -> documented validation error
    bad = client.get("/api/v1/reports/export", params={"report": "wat"})
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "unknown_report"

    # Export without a session is unauthorised
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as anonymous:
        anon = anonymous.get(
            "/api/v1/reports/export", params={"report": "sales"}
        )
        assert anon.status_code == 401


def test_reports_are_tenant_scoped(client: CSRFClient, client2: CSRFClient):
    register(client, "owner@example.com")
    create_business(client, "Business A")
    make_sale(client, quantity="1", price="1000", amount_paid="1000")

    register(client2, "other@example.com")
    create_business(client2, "Business B")

    overview = client2.get("/api/v1/reports/overview").json()
    assert float(overview["sales_today"]) == 0.0
    assert overview["transaction_count_today"] == 0

    sales = client2.get("/api/v1/reports/sales").json()
    assert sales["totals"]["transaction_count"] == 0

    debts = client2.get("/api/v1/reports/debts").json()
    assert debts["sale_count"] == 0

    export = client2.get("/api/v1/reports/export", params={"report": "sales"})
    assert export.status_code == 200
    assert len(export.text.strip().splitlines()) == 1  # header only


def test_reports_require_authentication():
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as anon:
        for path in ("/api/v1/reports/overview", "/api/v1/reports/sales",
                     "/api/v1/reports/debts"):
            assert anon.get(path).status_code == 401, path
