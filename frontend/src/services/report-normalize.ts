/**
 * Tolerant report payload normalization (backend is built in parallel
 * against PRD §7/§11 — we accept documented aliases and never invent
 * numbers; absent metrics simply don't render).
 */

export interface ReportMetric {
  key: string;
  value: string;
}

export interface ReportSeriesPoint {
  label: string;
  value: string;
}

export interface NormalizedReport {
  metrics: ReportMetric[];
  series: ReportSeriesPoint[];
  rows: Array<Record<string, unknown>>;
}

export type ReportKey =
  | "sales"
  | "payments"
  | "outstanding"
  | "products"
  | "customers"
  | "deliveries";

const str = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value.toFixed(2);
  if (typeof value === "string" && value !== "") return value;
  return null;
};

/** Read the first matching key from an object. */
export function pick(row: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = row[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
}

function asRecordArray(value: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(value)) return value as Array<Record<string, unknown>>;
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["items", "results", "data", "rows", "rows_out", "breakdown"]) {
      if (Array.isArray(obj[key])) return obj[key] as Array<Record<string, unknown>>;
    }
  }
  return [];
}

const METRIC_KEYS: Record<ReportKey, string[]> = {
  sales: [
    "gross_sales",
    "total_sales",
    "sales_total",
    "net_sales",
    "transaction_count",
    "sales_count",
    "count",
    "average_sale",
    "avg_sale",
  ],
  payments: [
    "payments_received",
    "total_payments",
    "payments_total",
    "payment_count",
    "count",
    "avg_payment",
  ],
  outstanding: [
    "outstanding_total",
    "outstanding",
    "total_outstanding",
    "outstanding_balance",
    "sale_count",
    "count",
    "customer_count",
  ],
  products: [
    "units_sold",
    "quantity_sold",
    "revenue",
    "gross_sales",
    "product_count",
    "count",
  ],
  customers: [
    "customer_count",
    "count",
    "total_purchases",
    "purchases_total",
    "outstanding_total",
  ],
  deliveries: [
    "total_deliveries",
    "deliveries_count",
    "count",
    "delivered_count",
    "pending_count",
    "on_time_rate",
    "failed_count",
  ],
};

const SERIES_KEYS: Record<ReportKey, string[]> = {
  sales: ["sales", "gross_sales", "total", "amount", "value"],
  payments: ["payments", "payments_received", "total", "amount", "value"],
  outstanding: ["outstanding", "total", "amount", "value"],
  products: ["revenue", "gross_sales", "total", "amount", "value"],
  customers: ["total_purchases", "purchases", "total", "amount", "value"],
  deliveries: ["count", "total", "deliveries", "value"],
};

const LABEL_KEYS = ["date", "period", "label", "day", "name", "product", "customer", "status", "week", "month"];

const ROW_KEYS: Record<ReportKey, string[]> = {
  sales: ["date", "period", "day", "week", "month", "transaction_count", "count", "gross_sales", "net_sales", "total", "amount"],
  payments: ["date", "period", "day", "method", "payment_method", "payment_count", "count", "amount", "total", "payments_received"],
  outstanding: ["customer", "customer_name", "transaction", "transaction_number", "sale_date", "total_amount", "amount_paid", "balance", "outstanding"],
  products: ["product", "product_name", "name", "sku", "quantity_sold", "units_sold", "revenue", "gross_sales", "total"],
  customers: ["customer", "customer_name", "name", "phone_number", "transaction_count", "purchase_count", "total_purchases", "purchases", "outstanding", "outstanding_balance"],
  deliveries: ["status", "date", "period", "count", "total", "delivered_count", "pending_count", "failed_count"],
};

/**
 * Normalize a `/reports/{type}` payload into metrics + chart series + rows.
 */
export function normalizeReport(report: ReportKey, payload: unknown): NormalizedReport {
  const root = (payload ?? {}) as Record<string, unknown>;
  const summary = (root.summary ?? root.metrics ?? root.totals ?? root) as Record<string, unknown>;
  const listSource =
    root.rows ?? root.items ?? root.results ?? root.data ?? root.breakdown ?? root.series ?? root;

  // ---- metrics ----
  const metrics: ReportMetric[] = [];
  const seen = new Set<string>();
  for (const key of METRIC_KEYS[report]) {
    if (seen.has(key)) continue;
    const value = str(summary[key]);
    if (value !== null) {
      metrics.push({ key, value });
      seen.add(key);
    }
  }

  // ---- series (chart) ----
  const seriesRaw =
    (Array.isArray(root.trend) && root.trend) ||
    (Array.isArray(root.series) && root.series) ||
    (Array.isArray(summary.trend) && summary.trend) ||
    (Array.isArray(listSource) && listSource) ||
    [];
  const series: ReportSeriesPoint[] = seriesRaw
    .map((point) => {
      const p = (point ?? {}) as Record<string, unknown>;
      const label = String(pick(p, ...LABEL_KEYS) ?? "");
      const rawValue = pick(p, ...SERIES_KEYS[report]);
      const value = str(rawValue);
      if (!label || value === null) return null;
      return { label, value };
    })
    .filter((point): point is ReportSeriesPoint => point !== null);

  // ---- rows ----
  const rows = asRecordArray(listSource);

  return { metrics, series, rows };
}

/**
 * Choose display columns for a report table: preferred keys that actually
 * appear in the data (falls back to whatever the first row carries).
 */
export function reportColumns(report: ReportKey, rows: Array<Record<string, unknown>>): string[] {
  if (rows.length === 0) return [];
  const present = new Set<string>();
  for (const row of rows) for (const key of Object.keys(row)) present.add(key);

  const preferred = ROW_KEYS[report].filter((key) => present.has(key));
  if (preferred.length > 0) return preferred;

  // Fallback: first few keys of the first row (skip volatile ids).
  return Object.keys(rows[0])
    .filter((key) => !key.endsWith("_id") && key !== "id" && key !== "business_id")
    .slice(0, 6);
}
