"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer, BarChart3, FileText } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { reportService } from "@/services/reports";
import {
  normalizeReport,
  reportColumns,
  pick,
  type ReportKey,
} from "@/services/report-normalize";
import { formatMoney } from "@/lib/money";
import { downloadFile } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { ReportBarChart } from "@/components/reports/report-chart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

// ---------------------------------------------------------------------------
// Report catalogue — every report states what it measures (PRD §11).
// ---------------------------------------------------------------------------

interface MetricMeta {
  label: string;
  definition: string;
  money?: boolean;
}

const METRIC_META: Record<string, MetricMeta> = {
  gross_sales: {
    label: "Gross sales",
    definition: "Sum of completed sale totals before refunds, using the documented discount treatment.",
    money: true,
  },
  total_sales: { label: "Gross sales", definition: "Sum of completed sale totals before refunds.", money: true },
  sales_total: { label: "Gross sales", definition: "Sum of completed sale totals before refunds.", money: true },
  net_sales: {
    label: "Net sales",
    definition: "Completed sales less recorded refunds/adjustments.",
    money: true,
  },
  transaction_count: {
    label: "Transactions",
    definition: "Number of completed sales in the selected period.",
  },
  sales_count: { label: "Transactions", definition: "Number of completed sales in the selected period." },
  count: { label: "Count", definition: "Number of records in the selected period." },
  average_sale: { label: "Average sale", definition: "Gross sales ÷ transaction count for the period.", money: true },
  avg_sale: { label: "Average sale", definition: "Gross sales ÷ transaction count for the period.", money: true },

  payments_received: {
    label: "Payments received",
    definition: "Valid payment entries received in the selected period, net of applicable refunds.",
    money: true,
  },
  total_payments: {
    label: "Payments received",
    definition: "Valid payment entries received in the selected period, net of applicable refunds.",
    money: true,
  },
  payments_total: {
    label: "Payments received",
    definition: "Valid payment entries received in the selected period, net of applicable refunds.",
    money: true,
  },
  payment_count: { label: "Payment entries", definition: "Number of valid payments recorded in the period." },
  avg_payment: { label: "Average payment", definition: "Payments received ÷ payment entries.", money: true },

  outstanding_total: {
    label: "Outstanding balance",
    definition: "Amount due on valid sales minus net valid payments allocated to those sales.",
    money: true,
  },
  outstanding: {
    label: "Outstanding balance",
    definition: "Amount due on valid sales minus net valid payments allocated to those sales.",
    money: true,
  },
  total_outstanding: {
    label: "Outstanding balance",
    definition: "Amount due on valid sales minus net valid payments allocated to those sales.",
    money: true,
  },
  outstanding_balance: {
    label: "Outstanding balance",
    definition: "Amount due on valid sales minus net valid payments allocated to those sales.",
    money: true,
  },
  sale_count: { label: "Sales with balance", definition: "Valid sales that still have an amount due." },
  customer_count: { label: "Customers", definition: "Customers with activity in the selected period." },

  units_sold: { label: "Units sold", definition: "Total product quantity sold in the selected period." },
  quantity_sold: { label: "Units sold", definition: "Total product quantity sold in the selected period." },
  revenue: { label: "Product revenue", definition: "Gross sales attributed to products in the selected period.", money: true },
  product_count: { label: "Products sold", definition: "Distinct products sold in the selected period." },

  total_purchases: {
    label: "Purchase value",
    definition: "Sum of completed sale totals for these customers in the selected period.",
    money: true,
  },
  purchases_total: {
    label: "Purchase value",
    definition: "Sum of completed sale totals for these customers in the selected period.",
    money: true,
  },

  total_deliveries: { label: "Deliveries", definition: "Deliveries created in the selected period." },
  deliveries_count: { label: "Deliveries", definition: "Deliveries created in the selected period." },
  delivered_count: {
    label: "Delivered",
    definition: "Deliveries marked delivered in the selected period.",
  },
  pending_count: {
    label: "Pending deliveries",
    definition: "Deliveries not yet delivered, failed or cancelled.",
  },
  on_time_rate: { label: "On-time rate", definition: "Share of deliveries completed by their expected date." },
  failed_count: { label: "Failed deliveries", definition: "Deliveries marked failed in the selected period." },
};

interface ReportDef {
  key: ReportKey;
  label: string;
  definition: string;
  endpoint: "sales" | "payments" | "debts" | "products" | "customers" | "deliveries";
  valueLabel: string;
}

const REPORTS: ReportDef[] = [
  {
    key: "sales",
    label: "Sales",
    definition:
      "Gross sales and transaction counts for completed sales, grouped by the selected period (business-local dates).",
    endpoint: "sales",
    valueLabel: "Gross sales",
  },
  {
    key: "payments",
    label: "Payments received",
    definition:
      "Valid payment entries received in the selected period, net of applicable refunds — sales are reported by payment date, not sale date.",
    endpoint: "payments",
    valueLabel: "Payments",
  },
  {
    key: "outstanding",
    label: "Outstanding balances",
    definition: "Amount due on valid sales minus net valid payments allocated to those sales.",
    endpoint: "debts",
    valueLabel: "Balance",
  },
  {
    key: "products",
    label: "Best-selling products",
    definition: "Products ranked by quantity sold and product revenue in the selected period.",
    endpoint: "products",
    valueLabel: "Revenue",
  },
  {
    key: "customers",
    label: "Top customers",
    definition: "Customers ranked by purchase value (completed sale totals) in the selected period.",
    endpoint: "customers",
    valueLabel: "Purchase value",
  },
  {
    key: "deliveries",
    label: "Delivery statistics",
    definition: "Delivery outcomes in the selected period — pending, delivered, failed and cancelled counts.",
    endpoint: "deliveries",
    valueLabel: "Deliveries",
  },
];

const COLUMN_LABELS: Record<string, string> = {
  date: "Date",
  period: "Period",
  day: "Day",
  week: "Week",
  month: "Month",
  method: "Method",
  payment_method: "Method",
  transaction_count: "Transactions",
  count: "Count",
  payment_count: "Payments",
  gross_sales: "Gross sales",
  net_sales: "Net sales",
  total: "Total",
  amount: "Amount",
  payments_received: "Payments received",
  customer: "Customer",
  customer_name: "Customer",
  name: "Name",
  product: "Product",
  product_name: "Product",
  sku: "SKU",
  phone_number: "Phone",
  transaction: "Transaction",
  transaction_number: "Transaction",
  sale_date: "Sale date",
  total_amount: "Total",
  amount_paid: "Paid",
  balance: "Balance",
  outstanding: "Outstanding",
  outstanding_balance: "Outstanding",
  quantity_sold: "Units sold",
  units_sold: "Units sold",
  revenue: "Revenue",
  purchase_count: "Purchases",
  total_purchases: "Purchases",
  purchases: "Purchases",
  status: "Status",
  delivered_count: "Delivered",
  pending_count: "Pending",
  failed_count: "Failed",
};

const MONEY_COLUMN_HINTS = [
  "sales",
  "amount",
  "revenue",
  "balance",
  "outstanding",
  "total",
  "purchases",
  "payments",
  "value",
  "money",
];

function humanize(key: string): string {
  return key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function isMoneyColumn(key: string): boolean {
  if (key === "count" || key.endsWith("_count") || key.includes("quantity") || key.includes("units")) {
    return false;
  }
  return MONEY_COLUMN_HINTS.some((hint) => key.includes(hint));
}

function quickRange(days: number | "month" | "last_month" | "today"): { from: string; to: string } {
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const now = new Date();
  if (days === "today") return { from: iso(now), to: iso(now) };
  if (days === "month") {
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: iso(first), to: iso(now) };
  }
  if (days === "last_month") {
    const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const last = new Date(now.getFullYear(), now.getMonth(), 0);
    return { from: iso(first), to: iso(last) };
  }
  const start = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  return { from: iso(start), to: iso(now) };
}

// ---------------------------------------------------------------------------

export default function ReportsPage() {
  const { business } = useAuth();
  const { toast } = useToast();
  const currency = business?.currency_code ?? "NGN";

  const [reportKey, setReportKey] = React.useState<ReportKey>("sales");
  const [granularity, setGranularity] = React.useState<"daily" | "weekly" | "monthly" | "yearly">("daily");
  const [from, setFrom] = React.useState(() => quickRange(30).from);
  const [to, setTo] = React.useState(() => quickRange(30).to);
  const [paymentStatus, setPaymentStatus] = React.useState("all");
  const [deliveryStatus, setDeliveryStatus] = React.useState("all");
  const [exporting, setExporting] = React.useState(false);

  const reportDef = REPORTS.find((r) => r.key === reportKey)!;

  const query = useQuery({
    queryKey: ["report", reportKey, { from, to, granularity, paymentStatus, deliveryStatus }],
    queryFn: async () => {
      const params: Record<string, string | undefined> = {
        from: from || undefined,
        to: to || undefined,
        date_from: from || undefined,
        date_to: to || undefined,
        payment_status: paymentStatus === "all" ? undefined : paymentStatus,
        delivery_status: deliveryStatus === "all" ? undefined : deliveryStatus,
        granularity: reportKey === "sales" ? granularity : undefined,
        period: reportKey === "sales" ? granularity : undefined,
        range: undefined,
      };
      let payload: unknown;
      switch (reportDef.endpoint) {
        case "sales":
          payload = await reportService.sales(params);
          break;
        case "payments":
          payload = await reportService.payments(params);
          break;
        case "debts":
          payload = await reportService.debts(params);
          break;
        case "products":
          payload = await reportService.products(params);
          break;
        case "customers":
          payload = await reportService.customers(params);
          break;
        case "deliveries":
          payload = await reportService.deliveries(params);
          break;
      }
      return normalizeReport(reportKey, payload);
    },
    placeholderData: (previous) => previous,
  });

  const data = query.data;
  const columns = reportColumns(reportKey, data?.rows ?? []);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = await reportService.exportCsv({
        report: reportKey,
        format: "csv",
        from: from || undefined,
        to: to || undefined,
        granularity: reportKey === "sales" ? granularity : undefined,
        payment_status: paymentStatus === "all" ? undefined : paymentStatus,
        delivery_status: deliveryStatus === "all" ? undefined : deliveryStatus,
      });
      downloadFile(
        `ledgerly-${reportKey}-${from || "start"}-${to || "today"}.csv`,
        csv,
      );
      toast({ title: "Export ready", description: "Your CSV has been downloaded.", tone: "success" });
    } catch (error) {
      // Fallback: build the CSV from the data already on screen.
      try {
        if (!data || data.rows.length === 0) throw error;
        const header = columns.map((column) => COLUMN_LABELS[column] ?? humanize(column));
        const rows = data.rows.map((row) =>
          columns.map((column) => String(pick(row, column) ?? "")),
        );
        const escape = (value: string) =>
          /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
        const csv = [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
        downloadFile(`ledgerly-${reportKey}-${from || "start"}-${to || "today"}.csv`, csv);
        toast({
          title: "Export ready (from this screen)",
          description: error instanceof Error ? error.message : "Server export unavailable.",
          tone: "info",
        });
      } catch {
        toast({ title: "Export failed", description: "Please try again.", tone: "error" });
      }
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports"
        description="What your business did — clearly labelled, never mixed together."
        actions={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={exporting}
              onClick={() => void exportCsv()}
              icon={<Download className="h-4 w-4" aria-hidden />}
            >
              Export CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()} icon={<Printer className="h-4 w-4" aria-hidden />}>
              Print / PDF
            </Button>
          </div>
        }
      />

      {/* Report picker */}
      <div className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Report type">
        {REPORTS.map((report) => (
          <button
            key={report.key}
            type="button"
            role="tab"
            aria-selected={reportKey === report.key}
            onClick={() => setReportKey(report.key)}
            className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition ${
              reportKey === report.key
                ? "bg-[var(--navy)] text-white"
                : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]"
            }`}
          >
            {report.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-4 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div>
            <p className="mb-1.5 text-[13px] font-semibold text-[var(--text)]">Quick range</p>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { label: "Today", range: "today" as const },
                  { label: "7 days", range: 7 as const },
                  { label: "30 days", range: 30 as const },
                  { label: "This month", range: "month" as const },
                  { label: "Last month", range: "last_month" as const },
                ]
              ).map((preset) => {
                const active = from === quickRange(preset.range).from && to === quickRange(preset.range).to;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      const next = quickRange(preset.range);
                      setFrom(next.from);
                      setTo(next.to);
                    }}
                    aria-pressed={active}
                    className={`h-9 rounded-[var(--radius-control)] px-3 text-[13px] font-semibold transition ${
                      active
                        ? "bg-[var(--primary-soft)] text-[var(--green)]"
                        : "border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <div>
              <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="report-from">
                From
              </label>
              <Input id="report-from" type="date" className="mt-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div>
              <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="report-to">
                To
              </label>
              <Input id="report-to" type="date" className="mt-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {reportKey === "sales" && (
              <div>
                <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="report-granularity">
                  Group by
                </label>
                <Select
                  id="report-granularity"
                  className="mt-1.5"
                  value={granularity}
                  onChange={(e) => setGranularity(e.target.value as typeof granularity)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </div>
            )}
            {reportKey === "sales" && (
              <div>
                <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="report-payment-status">
                  Payment status
                </label>
                <Select
                  id="report-payment-status"
                  className="mt-1.5"
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="partially_paid">Partially paid</option>
                  <option value="paid">Paid</option>
                </Select>
              </div>
            )}
            {reportKey === "deliveries" && (
              <div>
                <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="report-delivery-status">
                  Delivery status
                </label>
                <Select
                  id="report-delivery-status"
                  className="mt-1.5"
                  value={deliveryStatus}
                  onChange={(e) => setDeliveryStatus(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="pending">Pending</option>
                  <option value="preparing">Preparing</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="delivered">Delivered</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </Select>
              </div>
            )}
          </div>
        </div>

        <p className="mt-3 flex items-start gap-1.5 border-t border-[var(--border)] pt-3 text-[13px] text-[var(--text-secondary)]">
          <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            <span className="font-semibold text-[var(--text)]">{reportDef.label}:</span> {reportDef.definition}
          </span>
        </p>
      </div>

      {query.isLoading ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-card)]" />
            ))}
          </div>
          <Skeleton className="h-72 w-full rounded-[var(--radius-card)]" />
        </div>
      ) : query.isError ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <ErrorState
            message="This report couldn't be loaded. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : !data || (data.metrics.length === 0 && data.rows.length === 0 && data.series.length === 0) ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" aria-hidden />}
            title="No data for this period"
            description="Try a wider date range, or record a few transactions first."
          />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Metrics */}
          {data.metrics.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.metrics.map((metric) => {
                const meta = METRIC_META[metric.key] ?? {
                  label: humanize(metric.key),
                  definition: `Reported for ${from || "the start"} to ${to || "today"}.`,
                };
                const isCount = !meta.money && !isMoneyColumn(metric.key);
                return (
                  <div
                    key={metric.key}
                    className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]"
                  >
                    <p className="text-[13px] text-[var(--text-secondary)]" title={meta.definition}>
                      {meta.label}
                    </p>
                    <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">
                      {meta.money && !isCount
                        ? formatMoney(metric.value, currency)
                        : Number(metric.value).toLocaleString(undefined, {
                            maximumFractionDigits: metric.key === "on_time_rate" ? 1 : 0,
                          })}
                    </p>
                    <p className="mt-1.5 text-[12px] leading-snug text-[var(--text-muted)]">{meta.definition}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Chart */}
          {data.series.length > 1 && (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
              <h2 className="mb-3 text-[15px] font-semibold text-[var(--text)]">{reportDef.label} trend</h2>
              <ReportBarChart points={data.series} currency={currency} valueLabel={reportDef.valueLabel} />
            </div>
          )}

          {/* Table */}
          {data.rows.length > 0 && columns.length > 0 && (
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--muted)] text-left text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">
                    <tr>
                      {columns.map((column) => (
                        <th key={column} className="px-4 py-3 whitespace-nowrap">
                          {COLUMN_LABELS[column] ?? humanize(column)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {data.rows.map((row, index) => (
                      <tr key={index}>
                        {columns.map((column) => {
                          const value = pick(row, column);
                          const display =
                            value === undefined || value === null
                              ? "—"
                              : isMoneyColumn(column) && !Number.isNaN(Number(value))
                                ? formatMoney(String(value), currency)
                                : typeof value === "number"
                                  ? value.toLocaleString()
                                  : String(value);
                          return (
                            <td
                              key={column}
                              className={`px-4 py-3 ${
                                isMoneyColumn(column) ? "amount text-right text-[var(--text)]" : "text-[var(--text)]"
                              }`}
                            >
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
