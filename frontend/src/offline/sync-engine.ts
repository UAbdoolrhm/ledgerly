import { syncService } from "@/services/sync";
import { ApiError } from "@/services/client";
import { getLocalSales, getQueue, type LocalSaleStore, type OfflineQueue } from "./queue";
import type { OfflineStorage, QueueOperation, Scope } from "./types";
import { idbStorage } from "./idb";
import type { SyncOperationPayload, SyncOperationType, SyncPushResponse } from "@/types/api";

export interface SyncEngineOptions {
  storage?: OfflineStorage;
  /** Injectable for tests. */
  push?: (operations: SyncOperationPayload[]) => Promise<SyncPushResponse>;
  maxAttempts?: number;
}

export interface SyncState {
  syncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  /** Set when the most recent run had at least one actionable failure. */
  actionRequired: boolean;
  /**
   * The server answered 401: the session expired. Queued records are kept
   * and the queue pauses until the user signs in again (PRD §8.4).
   */
  sessionExpired: boolean;
}

type Listener = (state: SyncState) => void;

const FRIENDLY: Record<string, string> = {
  network_error: "You're offline. Your records stay safe on this device until you reconnect.",
  validation_error: "The server rejected one of the queued records. Review it and try again.",
  forbidden: "You don't have permission to save this record.",
  conflict: "This record changed on another device. Review it before syncing again.",
};

function friendlyMessage(code: string | null | undefined, fallback: string): string {
  if (!code) return fallback;
  return FRIENDLY[code] ?? fallback;
}

const SESSION_EXPIRED_MESSAGE =
  "Your sign-in has expired. Sign in again to back up the records saved on this device — they are safe.";

/**
 * Server error codes worth retrying automatically. Anything else is a
 * business-rule rejection (e.g. payment_exceeds_balance) that will fail the
 * same way every time, so it becomes "action required" for the user instead.
 */
const RETRYABLE_CODES = new Set(["internal_error", "rate_limited", "transaction_number_conflict"]);

/** Queue entries written by earlier app versions used different operation names. */
const LEGACY_OPERATIONS: Record<string, SyncOperationType> = {
  create_sale: "sale.create",
  record_payment: "payment.create",
  create_customer: "customer.create",
};

/** Bring a queued entry up to the current sync contract before sending it. */
export function toPushPayload(op: QueueOperation): SyncOperationPayload {
  const legacy = LEGACY_OPERATIONS[op.operation_type as string];
  let payload = op.payload;
  if (legacy === "sale.create") {
    // Old entries stored the form's field names; translate to SaleCreateIn.
    const { order_discount, delivery_expected_date, ...rest } = payload as Record<string, unknown>;
    payload = {
      ...rest,
      discount_amount: (rest.discount_amount as string | undefined) ?? order_discount ?? "0",
      expected_delivery_at: (rest.expected_delivery_at as string | undefined) ?? delivery_expected_date ?? null,
    };
  }
  return {
    idempotency_key: op.idempotency_key,
    operation_type: legacy ?? op.operation_type,
    entity_type: op.entity_type,
    entity_id: op.entity_id,
    payload,
    created_at: op.created_at,
  };
}

/**
 * Sync engine (PRD §8.3–§8.4).
 *
 * - Runs on app open, on connectivity return, and on manual retry.
 * - POSTs queued operations to /sync/push with their idempotency keys.
 * - Marks a record synced ONLY after server confirmation.
 * - Never deletes a local record before confirmation.
 * - Retries reuse the same idempotency key.
 */
export class SyncEngine {
  private readonly storage: OfflineStorage;
  private readonly queue: OfflineQueue;
  private readonly localSales: LocalSaleStore;
  private readonly push: (operations: SyncOperationPayload[]) => Promise<SyncPushResponse>;
  private readonly maxAttempts: number;
  private readonly listeners = new Set<Listener>();
  private running = false;
  private state: SyncState = {
    syncing: false,
    pendingCount: 0,
    failedCount: 0,
    conflictCount: 0,
    lastSyncedAt: null,
    lastError: null,
    actionRequired: false,
    sessionExpired: false,
  };

  constructor(options: SyncEngineOptions = {}) {
    this.storage = options.storage ?? idbStorage;
    this.queue = getQueue(this.storage);
    this.localSales = getLocalSales(this.storage);
    this.push = options.push ?? ((ops) => syncService.push(ops));
    this.maxAttempts = options.maxAttempts ?? 25;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getState(): SyncState {
    return this.state;
  }

  private emit(patch: Partial<SyncState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }

  /** Refresh counts (call after local writes). */
  async refresh(scope: Scope): Promise<void> {
    const ops = await this.queue.list(scope);
    this.emit({
      pendingCount: ops.filter((o) => o.status === "pending" || o.status === "syncing").length,
      failedCount: ops.filter((o) => o.status === "failed").length,
      conflictCount: ops.filter((o) => o.status === "conflict").length,
      actionRequired: ops.some((o) => o.status === "failed" || o.status === "conflict"),
    });
    const meta = await this.storage.getMeta(`sync:${scope}`);
    if (meta?.last_synced_at) this.emit({ lastSyncedAt: meta.last_synced_at });
  }

  /**
   * Push every retryable operation for the scope.
   * Returns true when the queue is fully drained.
   */
  async runSync(scope: Scope): Promise<boolean> {
    if (this.running) return false;
    this.running = true;
    this.emit({ syncing: true, lastError: null });

    try {
      const ops = await this.queue.listRetryable(scope);
      const eligible = ops.filter((o) => o.attempts < this.maxAttempts);
      if (eligible.length === 0) {
        await this.refresh(scope);
        return true;
      }

      const payloads: SyncOperationPayload[] = eligible.map(toPushPayload);

      for (const op of eligible) await this.queue.markSyncing(op.idempotency_key);

      let response: SyncPushResponse;
      try {
        response = await this.push(payloads);
      } catch (error) {
        // Network/server/auth failure — keep everything, revert to pending, retry later.
        // Nothing here counts as a failed attempt: the server never judged the records.
        const expired = error instanceof ApiError && error.status === 401;
        const message = expired
          ? SESSION_EXPIRED_MESSAGE
          : error instanceof Error
            ? error.message
            : "Sync failed. Please try again.";
        for (const op of eligible) await this.queue.markPending(op.idempotency_key, message);
        await this.refresh(scope);
        this.emit({ syncing: false, lastError: message, sessionExpired: expired });
        return false;
      }
      this.emit({ sessionExpired: false });

      const byKey = new Map(
        (response.results ?? []).map((r) => [r.idempotency_key, r] as const),
      );

      for (const op of eligible) {
        const result = byKey.get(op.idempotency_key);
        if (!result) {
          // No result for this key — the server may not have processed it.
          await this.queue.markPending(op.idempotency_key, "No confirmation received yet.");
          continue;
        }
        if (result.status === "applied" || result.status === "duplicate") {
          // Confirmed by the server — only now may the entry leave the queue.
          await this.queue.markSynced(op.idempotency_key);
          if (op.entity_type === "sale") {
            await this.localSales.markSynced(op.entity_id, result.entity_id ?? "");
          }
          continue;
        }

        const code = result.error?.code ?? null;
        const msg =
          result.error?.message ??
          friendlyMessage(code, "The server could not save this record.");
        if (code && !RETRYABLE_CODES.has(code)) {
          // Business-rule rejection: retrying cannot help. Keep it, ask the user.
          await this.queue.markConflict(op.idempotency_key, msg);
          if (op.entity_type === "sale") await this.localSales.markConflict(op.entity_id, msg);
        } else {
          await this.queue.markFailed(op.idempotency_key, msg);
          if (op.entity_type === "sale") await this.localSales.markFailed(op.entity_id, msg);
        }
      }

      const drained = (await this.queue.listRetryable(scope)).length === 0;
      const meta = await this.storage.getMeta(`sync:${scope}`);
      await this.storage.putMeta({
        key: `sync:${scope}`,
        last_synced_at: drained ? new Date().toISOString() : (meta?.last_synced_at ?? null),
        cursor: meta?.cursor ?? null,
      });

      await this.refresh(scope);
      this.emit({
        syncing: false,
        lastSyncedAt: drained ? new Date().toISOString() : (meta?.last_synced_at ?? null),
      });
      return drained;
    } finally {
      this.running = false;
      // Every exit path (including "nothing to send") must clear the flag,
      // or the Retry / Try now buttons stay disabled for the whole session.
      if (this.state.syncing) this.emit({ syncing: false });
    }
  }
}

let engine: SyncEngine | null = null;

export function getSyncEngine(options?: SyncEngineOptions): SyncEngine {
  if (!engine) engine = new SyncEngine(options);
  return engine;
}

/** Test helper — drop the singleton. */
export function resetSyncEngine(): void {
  engine = null;
}
