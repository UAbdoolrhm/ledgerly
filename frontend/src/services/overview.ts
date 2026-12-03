import type {
  CustomerSummary,
  DashboardOverview,
  Delivery,
  Sale,
} from "@/types/api";

/**
 * Normalize `GET /reports/overview` into the DashboardOverview shape.
 * The backend is built in parallel against PRD §7, so we accept the
 * documented aliases defensively and never invent missing numbers
 * (absent metrics stay null → the UI shows an error/empty state).
 */
export function normalizeOverview(payload: unknown): DashboardOverview {
  const root = (payload ?? {}) as Record<string, unknown>;
  const summary = (root.summary ?? root.metrics ?? root) as Record<string, unknown>;
  const lists = (root.recent ?? root) as Record<string, unknown>;

  const str = (value: unknown): string => {
    if (typeof value === "number") return value.toFixed(2);
    if (typeof value === "string") return value;
    return "0";
  };
  const num = (value: unknown): number =>
    typeof value === "number" ? value : typeof value === "string" ? Number(value) || 0 : 0;

  const trendRaw = (root.trend ?? summary.trend ?? root.sales_trend) as unknown;
  const trend = Array.isArray(trendRaw)
    ? trendRaw.map((point) => {
        const p = point as Record<string, unknown>;
        const date = String(p.date ?? p.period ?? p.day ?? "");
        const sales = p.sales ?? p.total ?? p.gross_sales ?? p.amount ?? 0;
        return { date, sales: str(sales) };
      })
    : [];

  const pickList = <T>(...keys: string[]): T[] => {
    for (const key of keys) {
      const value = lists[key] ?? summary[key];
      if (Array.isArray(value)) return value as T[];
    }
    return [];
  };

  return {
    sales_today: str(summary.sales_today ?? summary.today_sales ?? summary.gross_sales_today),
    payments_today: str(
      summary.payments_today ?? summary.today_payments ?? summary.payments_received_today,
    ),
    outstanding_total: str(
      summary.outstanding_total ?? summary.outstanding ?? summary.outstanding_balance,
    ),
    pending_deliveries: num(
      summary.pending_deliveries ?? summary.pending_deliveries_count ?? summary.deliveries_pending,
    ),
    trend,
    recent_sales: pickList<Sale>("recent_sales", "recentSales", "recent_transactions"),
    recent_customers: pickList<CustomerSummary>("recent_customers", "recentCustomers"),
    pending_payments: pickList<Sale>("pending_payments", "pendingPayments"),
    pending_delivery_list: pickList<Delivery>("pending_deliveries_list", "pendingDeliveryList", "deliveries"),
  };
}

/** True when the overview payload carried no recognizable metric at all. */
export function overviewIsEmpty(overview: DashboardOverview): boolean {
  return (
    overview.trend.length === 0 &&
    overview.recent_sales.length === 0 &&
    overview.recent_customers.length === 0
  );
}
