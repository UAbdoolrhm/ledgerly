import { apiFetch } from "./client";
import { toItems, toPaginated } from "./list";
import type { Delivery, Paginated, Sale } from "@/types/api";

export interface DeliveriesQuery {
  status?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

/** Delivery endpoints (PRD §7.9). */
export const deliveryService = {
  async list(query: DeliveriesQuery = {}): Promise<Paginated<Delivery & { sale?: Sale }>> {
    const limit = query.limit ?? 25;
    const offset = query.offset ?? 0;
    const res = await apiFetch("/deliveries", {
      query: { ...query, limit, offset },
    });
    return toPaginated<Delivery & { sale?: Sale }>(res, limit, offset);
  },

  async get(id: string): Promise<Delivery & { sale?: Sale }> {
    return apiFetch<Delivery & { sale?: Sale }>(`/deliveries/${id}`);
  },

  async update(
    id: string,
    input: Partial<
      Pick<Delivery, "notes" | "expected_delivery_at" | "recipient_phone" | "address_snapshot">
    >,
  ): Promise<Delivery> {
    return apiFetch<Delivery>(`/deliveries/${id}`, { method: "PATCH", body: input });
  },

  /** Change status — creates server-side history (PRD §7.9). */
  async setStatus(id: string, status: string, notes?: string | null): Promise<Delivery> {
    return apiFetch<Delivery>(`/deliveries/${id}/status`, {
      method: "POST",
      body: { status, notes: notes ?? null },
    });
  },
};

export { toItems };
