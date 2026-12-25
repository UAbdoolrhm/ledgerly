import { paymentService } from "@/services/sales";
import { ApiError } from "@/services/client";
import { getQueue } from "./queue";
import { idbStorage } from "./idb";
import type { OfflineStorage, Scope } from "./types";
import type { RecordPaymentInput } from "@/types/api";

export interface SavePaymentResult {
  /** "server" = confirmed by the API; "local" = saved on this device only. */
  mode: "server" | "local";
}

/**
 * Record a payment on an existing sale (PRD §8.3, decision D5).
 *
 * Online → POST /sales/{id}/payments. If the network fails, the payment is
 * queued with the same idempotency key and sent by the sync engine later.
 * The server re-checks the balance then; an overpayment comes back as
 * "action required" instead of being stored.
 */
export async function savePayment(
  saleId: string,
  input: RecordPaymentInput,
  options: { scope: Scope; storage?: OfflineStorage },
): Promise<SavePaymentResult> {
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  if (online) {
    try {
      await paymentService.record(saleId, input);
      return { mode: "server" };
    } catch (error) {
      if (!(error instanceof ApiError && error.isUnreachable)) throw error;
    }
  }

  await getQueue(options.storage ?? idbStorage).enqueue({
    scope: options.scope,
    operation_type: "payment.create",
    entity_type: "payment",
    entity_id: input.idempotency_key,
    idempotency_key: input.idempotency_key,
    payload: { sale_id: saleId, ...input },
  });
  return { mode: "local" };
}
