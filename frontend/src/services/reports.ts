import { API_BASE, apiFetch } from "./client";

export type ReportQueryValue = string | number | boolean | null | undefined;
export type ReportQueryParams = Record<string, ReportQueryValue>;

/** Report endpoints (PRD §7.10). Metrics follow PRD §11 definitions. */
export const reportService = {
  async overview(query: { range?: "7d" | "30d" } = {}) {
    return apiFetch<Record<string, unknown>>("/reports/overview", { query });
  },

  async sales(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/sales", { query });
  },

  async payments(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/payments", { query });
  },

  async debts(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/debts", { query });
  },

  async products(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/products", { query });
  },

  async customers(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/customers", { query });
  },

  async deliveries(query: ReportQueryParams = {}) {
    return apiFetch<Record<string, unknown>>("/reports/deliveries", { query });
  },

  /**
   * Server-side CSV export (`GET /reports/export`, PRD §7.10 — preferred
   * over client-side generation). Returns raw CSV text.
   */
  async exportCsv(query: ReportQueryParams = {}): Promise<string> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") continue;
      params.set(key, String(value));
    }
    const res = await fetch(`${API_BASE}/reports/export?${params.toString()}`, {
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      let message = "Export failed. Please try again.";
      try {
        const parsed = JSON.parse(body) as { error?: { message?: string } };
        if (parsed.error?.message) message = parsed.error.message;
      } catch {
        /* not JSON */
      }
      throw new Error(message);
    }
    return res.text();
  },
};
