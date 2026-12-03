import { apiFetch } from "./client";
import { toPaginated } from "./list";
import type {
  CreateSaleInput,
  Paginated,
  RecordPaymentInput,
  Sale,
} from "@/types/api";

export interface SalesQuery {
  q?: string;
  from?: string;
  to?: string;
  payment_status?: string;
  delivery_status?: string;
  customer_id?: string;
  sort?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
}

/** Sales endpoints (PRD §7.7). */
export const salesService = {
  async list(query: SalesQuery = {}): Promise<Paginated<Sale>> {
    const limit = query.limit ?? 25;
    const offset = query.offset ?? 0;
    const res = await apiFetch("/sales", {
      query: {
        q: query.q,
        search: query.q,
        from: query.from,
        to: query.to,
        date_from: query.from,
        date_to: query.to,
        payment_status: query.payment_status,
        delivery_status: query.delivery_status,
        customer_id: query.customer_id,
        sort: query.sort,
        order: query.order,
        limit,
        offset,
      },
    });
    return toPaginated<Sale>(res, limit, offset);
  },

  async get(id: string): Promise<Sale> {
    return apiFetch<Sale>(`/sales/${id}`);
  },

  /**
   * Create a sale. The same `idempotency_key` must be reused on retries
   * so the backend can de-duplicate (PRD §7.7 / §8.3).
   */
  async create(input: CreateSaleInput): Promise<Sale> {
    return apiFetch<Sale>("/sales", {
      method: "POST",
      body: input,
      headers: { "Idempotency-Key": input.idempotency_key },
    });
  },

  async void(id: string, reason: string): Promise<Sale> {
    return apiFetch<Sale>(`/sales/${id}/void`, { method: "POST", body: { reason } });
  },

  async receipt(id: string): Promise<unknown> {
    return apiFetch(`/sales/${id}/receipt`);
  },
};

/** Payment endpoints (PRD §7.8). */
export const paymentService = {
  async forSale(saleId: string): Promise<Array<Sale["payments"]>> {
    const res = await apiFetch(`/sales/${saleId}/payments`);
    return Array.isArray(res) ? (res as Array<Sale["payments"]>) : ((res as { items?: Array<Sale["payments"]> }).items ?? []);
  },

  async record(saleId: string, input: RecordPaymentInput): Promise<unknown> {
    return apiFetch(`/sales/${saleId}/payments`, {
      method: "POST",
      body: input,
      headers: { "Idempotency-Key": input.idempotency_key },
    });
  },

  async void(paymentId: string, reason: string): Promise<unknown> {
    return apiFetch(`/payments/${paymentId}/void`, { method: "POST", body: { reason } });
  },

  async list(query: { from?: string; to?: string; limit?: number; offset?: number; q?: string } = {}) {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const res = await apiFetch("/payments", {
      query: { ...query, limit, offset },
    });
    return toPaginated(res, limit, offset);
  },
};
