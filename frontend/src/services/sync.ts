import { apiFetch } from "./client";
import type {
  SyncOperationPayload,
  SyncPushResponse,
  SyncPullResponse,
} from "@/types/api";

/** Synchronization endpoints (PRD §7.11 / §8.3). */
export const syncService = {
  /**
   * Submit queued offline operations. The client MUST reuse the same
   * `idempotency_key` on every retry; records are only marked synced
   * after the server confirms each key.
   */
  async push(operations: SyncOperationPayload[]): Promise<SyncPushResponse> {
    return apiFetch<SyncPushResponse>("/sync/push", {
      method: "POST",
      body: { operations },
    });
  },

  /** Pull server changes since a cursor. */
  async pull(cursor?: string | null): Promise<SyncPullResponse> {
    return apiFetch<SyncPullResponse>("/sync/pull", {
      query: { cursor: cursor ?? undefined },
    });
  },

  async status(): Promise<{ pending?: number; last_synced_at?: string | null }> {
    return apiFetch("/sync/status");
  },
};
