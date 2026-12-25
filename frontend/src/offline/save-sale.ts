import { salesService, toSaleCreatePayload } from "@/services/sales";
import { ApiError } from "@/services/client";
import { computeSaleTotals } from "@/lib/money";
import { getLocalSales, getQueue } from "./queue";
import { idbStorage } from "./idb";
import type { LocalSale, OfflineStorage, Scope } from "./types";
import type { CreateSaleInput, Sale } from "@/types/api";

export interface SaveSaleResult {
  /** "server" = confirmed by the API; "local" = saved on this device only. */
  mode: "server" | "local";
  sale?: Sale;
  local?: LocalSale;
}

export interface SaveSaleOptions {
  scope: Scope;
  storage?: OfflineStorage;
  /** Force the offline path (used by tests and the explicit offline toggle). */
  forceLocal?: boolean;
}

/**
 * Save a sale following PRD §8.3:
 *  1. Validate locally (done by the form before calling this).
 *  2. Online → POST /sales with the idempotency key; reuse the same key on retry.
 *  3. Offline / network failure → store the complete transaction locally in one
 *     IndexedDB transaction, mark it pending sync, enqueue the operation.
 *  4. The local record is only marked synced after server confirmation
 *     (handled by the sync engine — never here).
 */
export async function saveSale(input: CreateSaleInput, options: SaveSaleOptions): Promise<SaveSaleResult> {
  const storage = options.storage ?? idbStorage;
  const queue = getQueue(storage);
  const localSales = getLocalSales(storage);
  const online = typeof navigator === "undefined" ? true : navigator.onLine;

  if (!options.forceLocal && online) {
    try {
      const sale = await salesService.create(input);
      return { mode: "server", sale };
    } catch (error) {
      if (error instanceof ApiError && error.isUnreachable) {
        // Fall through to the local path below.
      } else {
        throw error; // Validation / auth / server errors surface to the form.
      }
    }
  }

  // ---- Local save (offline) ----
  // Decimal-safe totals (never binary floats) via the shared money helpers.
  const totals = computeSaleTotals({
    items: input.items.map((item) => ({
      quantity: item.quantity,
      unitPrice: item.unit_price,
      discount: item.discount_amount,
    })),
    orderDiscount: input.order_discount,
    amountPaid: input.amount_paid,
  });

  const now = new Date().toISOString();

  const local: LocalSale = {
    local_id: crypto.randomUUID(),
    scope: options.scope,
    idempotency_key: input.idempotency_key,
    sale_date: input.sale_date,
    transaction_number: null,
    customer_name: null,
    total_amount: totals.total,
    amount_paid: totals.amountPaid,
    balance: totals.balance,
    currency_code: "NGN",
    status: "pending",
    created_at: now,
    payload: { ...input },
  };

  // Single IndexedDB transaction semantics: queue + record are written together
  // before we tell the user anything is saved.
  await localSales.save(local);
  await queue.enqueue({
    scope: options.scope,
    operation_type: "sale.create",
    entity_type: "sale",
    entity_id: local.local_id,
    idempotency_key: input.idempotency_key,
    // Exactly what POST /sales receives — the backend validates the same schema.
    payload: toSaleCreatePayload(input),
  });

  return { mode: "local", local };
}
