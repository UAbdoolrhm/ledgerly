import { idbStorage } from "./idb";
import type {
  LocalSale,
  OfflineStorage,
  QueueOperation,
  Scope,
} from "./types";
import type { SyncOperationType } from "@/types/api";

export interface EnqueueInput {
  scope: Scope;
  operation_type: SyncOperationType;
  entity_type: string;
  entity_id: string;
  idempotency_key: string;
  payload: Record<string, unknown>;
}

/**
 * Offline operation queue.
 *
 * Rules (PRD §8.3):
 *  - Records are kept until the server confirms — never deleted early.
 *  - Retries reuse the same idempotency key.
 *  - Statuses: pending → syncing → (synced | failed | conflict).
 */
export class OfflineQueue {
  constructor(private storage: OfflineStorage) {}

  async enqueue(input: EnqueueInput): Promise<QueueOperation> {
    const now = new Date().toISOString();
    const existing = await this.storage.getOperation(input.idempotency_key);
    const op: QueueOperation = {
      idempotency_key: input.idempotency_key,
      scope: input.scope,
      operation_type: input.operation_type,
      entity_type: input.entity_type,
      entity_id: input.entity_id,
      payload: input.payload,
      status: existing?.status === "syncing" ? "pending" : (existing?.status ?? "pending"),
      attempts: existing?.attempts ?? 0,
      last_error: existing?.last_error ?? null,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    await this.storage.putOperation(op);
    return op;
  }

  async list(scope: Scope): Promise<QueueOperation[]> {
    const ops = await this.storage.listOperations(scope);
    return ops.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  /**
   * Operations eligible for a sync attempt.
   *
   * `syncing` is included: the engine runs one pass at a time, so an entry
   * still marked `syncing` when a pass starts was interrupted (app closed,
   * phone restarted mid-request). Resending is safe — the idempotency key
   * makes the server return the original result instead of a duplicate.
   */
  async listRetryable(scope: Scope): Promise<QueueOperation[]> {
    const ops = await this.list(scope);
    return ops.filter(
      (op) => op.status === "pending" || op.status === "failed" || op.status === "syncing",
    );
  }

  /** User chose to try an "action required" entry again (e.g. after fixing the cause). */
  async retry(idempotencyKey: string): Promise<void> {
    const op = await this.storage.getOperation(idempotencyKey);
    if (!op) return;
    await this.storage.putOperation({
      ...op,
      status: "pending",
      attempts: 0,
      updated_at: new Date().toISOString(),
    });
  }

  /** User explicitly discarded an entry the server will not accept. */
  async discard(idempotencyKey: string): Promise<void> {
    await this.storage.deleteOperation(idempotencyKey);
  }

  async get(idempotencyKey: string): Promise<QueueOperation | undefined> {
    return this.storage.getOperation(idempotencyKey);
  }

  async markSyncing(idempotencyKey: string): Promise<void> {
    const op = await this.storage.getOperation(idempotencyKey);
    if (!op) return;
    await this.storage.putOperation({
      ...op,
      status: "syncing",
      updated_at: new Date().toISOString(),
    });
  }

  /** Server confirmed — the queue entry is removed (record itself is kept). */
  async markSynced(idempotencyKey: string): Promise<void> {
    await this.storage.deleteOperation(idempotencyKey);
  }

  async markFailed(idempotencyKey: string, error: string): Promise<void> {
    const op = await this.storage.getOperation(idempotencyKey);
    if (!op) return;
    await this.storage.putOperation({
      ...op,
      status: "failed",
      attempts: op.attempts + 1,
      last_error: error,
      updated_at: new Date().toISOString(),
    });
  }

  async markConflict(idempotencyKey: string, message: string): Promise<void> {
    const op = await this.storage.getOperation(idempotencyKey);
    if (!op) return;
    await this.storage.putOperation({
      ...op,
      status: "conflict",
      last_error: message,
      updated_at: new Date().toISOString(),
    });
  }

  /** Revert an in-flight op to pending (network failure before any response). */
  async markPending(idempotencyKey: string, error?: string): Promise<void> {
    const op = await this.storage.getOperation(idempotencyKey);
    if (!op) return;
    await this.storage.putOperation({
      ...op,
      status: "pending",
      last_error: error ?? op.last_error ?? null,
      updated_at: new Date().toISOString(),
    });
  }

  async count(scope: Scope): Promise<number> {
    return (await this.list(scope)).length;
  }

  /** Pending + failed = "waiting to back up" badge count. */
  async pendingCount(scope: Scope): Promise<number> {
    const ops = await this.list(scope);
    return ops.filter(
      (op) => op.status === "pending" || op.status === "failed" || op.status === "syncing",
    ).length;
  }

  async hasFailures(scope: Scope): Promise<boolean> {
    const ops = await this.list(scope);
    return ops.some((op) => op.status === "failed" || op.status === "conflict");
  }
}

/** Local sale records. */
export class LocalSaleStore {
  constructor(private storage: OfflineStorage) {}

  async save(sale: LocalSale): Promise<void> {
    await this.storage.putLocalSale(sale);
  }

  async get(localId: string): Promise<LocalSale | undefined> {
    return this.storage.getLocalSale(localId);
  }

  async list(scope: Scope): Promise<LocalSale[]> {
    const sales = await this.storage.listLocalSales(scope);
    return sales.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async markSynced(localId: string, serverId: string): Promise<void> {
    await this.storage.updateLocalSale(localId, {
      status: "synced",
      server_id: serverId,
      error: null,
    });
  }

  async markFailed(localId: string, error: string): Promise<void> {
    await this.storage.updateLocalSale(localId, { status: "failed", error });
  }

  async markConflict(localId: string, error: string): Promise<void> {
    await this.storage.updateLocalSale(localId, { status: "conflict", error });
  }

  async pendingCount(scope: Scope): Promise<number> {
    const sales = await this.list(scope);
    return sales.filter((s) => s.status !== "synced").length;
  }
}

const queues = new Map<OfflineStorage, OfflineQueue>();
const saleStores = new Map<OfflineStorage, LocalSaleStore>();

export function getQueue(storage: OfflineStorage = idbStorage): OfflineQueue {
  let q = queues.get(storage);
  if (!q) {
    q = new OfflineQueue(storage);
    queues.set(storage, q);
  }
  return q;
}

export function getLocalSales(storage: OfflineStorage = idbStorage): LocalSaleStore {
  let s = saleStores.get(storage);
  if (!s) {
    s = new LocalSaleStore(storage);
    saleStores.set(storage, s);
  }
  return s;
}
