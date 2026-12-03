"""Report request/response schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel


class OverviewTrendPoint(BaseModel):
    date: date
    sales_total: Decimal
    payments_total: Decimal
    transaction_count: int


class RecentSaleOut(BaseModel):
    id: str
    transaction_number: str
    sale_date: date
    total_amount: Decimal
    balance: Decimal
    payment_status: str
    customer_name: str | None = None
    created_at: datetime


class OverviewOut(BaseModel):
    """Dashboard metrics — definitions follow PRD §11."""

    currency_code: str
    timezone: str
    local_date: date
    sales_today: Decimal  # gross sales (completed) booked today, business-local
    payments_today: Decimal  # valid payments received today, business-local
    outstanding_balance: Decimal  # amount due on valid sales minus net payments
    pending_deliveries: int  # pending/preparing/dispatched
    transaction_count_today: int
    trend: list[OverviewTrendPoint] = []
    recent_sales: list[RecentSaleOut] = []
    recent_pending_payments: list[RecentSaleOut] = []
    recent_pending_deliveries: list[dict] = []


class ReportRowOut(BaseModel):
    period: str
    transaction_count: int = 0
    gross_sales: Decimal = Decimal("0.00")
    payments_received: Decimal = Decimal("0.00")
    average_sale: Decimal | None = None


class SalesReportOut(BaseModel):
    grain: str
    date_from: date | None = None
    date_to: date | None = None
    currency_code: str
    rows: list[ReportRowOut]
    totals: ReportRowOut


class PaymentsReportOut(BaseModel):
    grain: str
    date_from: date | None = None
    date_to: date | None = None
    currency_code: str
    rows: list[ReportRowOut]
    totals: ReportRowOut


class DebtRowOut(BaseModel):
    sale_id: str
    transaction_number: str
    sale_date: date
    customer_name: str | None = None
    customer_id: str | None = None
    total_amount: Decimal
    amount_paid: Decimal
    balance: Decimal


class DebtsReportOut(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    currency_code: str
    rows: list[DebtRowOut]
    total_outstanding: Decimal
    sale_count: int


class ProductReportRowOut(BaseModel):
    product_id: str | None = None
    product_name: str
    quantity_sold: Decimal
    revenue: Decimal
    sale_count: int


class ProductsReportOut(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    currency_code: str
    rows: list[ProductReportRowOut]
    total_revenue: Decimal


class CustomerReportRowOut(BaseModel):
    customer_id: str
    customer_name: str
    sale_count: int
    total_purchases: Decimal
    amount_paid: Decimal
    outstanding_balance: Decimal


class CustomersReportOut(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    currency_code: str
    rows: list[CustomerReportRowOut]
    total_outstanding: Decimal


class DeliveriesReportOut(BaseModel):
    date_from: date | None = None
    date_to: date | None = None
    counts_by_status: dict[str, int]
    pending: int
    delivered: int
    total: int
