import { apiFetch } from "./client";
import { toPaginated } from "./list";
import type {
  Customer,
  CustomerInput,
  CustomerSummary,
  CustomerStatement,
  CustomerSummaryTotals,
  PreparedReminder,
  Paginated,
  Sale,
} from "@/types/api";

export interface CustomerQuery {
  q?: string;
  limit?: number;
  offset?: number;
  sort?: string;
  archived?: boolean;
}

/** Customer endpoints (PRD §7.5). */
export const customerService = {
  async list(query: CustomerQuery = {}): Promise<Paginated<CustomerSummary>> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const res = await apiFetch("/customers", {
      query: {
        q: query.q,
        search: query.q,
        limit,
        offset,
        sort: query.sort,
        archived: query.archived ? "true" : undefined,
      },
    });
    return toPaginated<CustomerSummary>(res, limit, offset);
  },

  async get(id: string): Promise<CustomerSummary> {
    return apiFetch<CustomerSummary>(`/customers/${id}`);
  },

  async create(input: CustomerInput): Promise<Customer> {
    return apiFetch<Customer>("/customers", { method: "POST", body: input });
  },

  async update(id: string, input: Partial<CustomerInput>): Promise<Customer> {
    return apiFetch<Customer>(`/customers/${id}`, { method: "PATCH", body: input });
  },

  /** Archive (soft-delete) — PRD §5.4. */
  async archive(id: string): Promise<void> {
    await apiFetch<void>(`/customers/${id}`, { method: "DELETE" });
  },

  async restore(id: string): Promise<Customer> {
    return apiFetch<Customer>(`/customers/${id}`, { method: "POST", body: { action: "restore" } });
  },

  async sales(id: string, query: { limit?: number; offset?: number } = {}): Promise<Paginated<Sale>> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const res = await apiFetch(`/customers/${id}/sales`, { query: { limit, offset } });
    return toPaginated<Sale>(res, limit, offset);
  },

  async summary(id: string): Promise<CustomerSummaryTotals> {
    return apiFetch<CustomerSummaryTotals>(`/customers/${id}/summary`);
  },

  /** Statement for a date range (PRD §10.3). Dates are business-local YYYY-MM-DD. */
  async statement(id: string, range: { from?: string; to?: string } = {}): Promise<CustomerStatement> {
    return apiFetch<CustomerStatement>(`/customers/${id}/statement`, {
      query: { from: range.from, to: range.to },
    });
  },

  /** Prepare a balance reminder; the user sends it themselves (Journey G). */
  async prepareReminder(id: string): Promise<PreparedReminder> {
    return apiFetch<PreparedReminder>(`/customers/${id}/reminders`, { method: "POST" });
  },
};
