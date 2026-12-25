import type { SyncOperationType } from "@/types/api";

/**
 * Offline data model.
 *
 * Everything is scoped to `userId:businessId` so a shared device never
 * leaks one business's cached data to another user (PRD §8.2).
 */

export type Scope = string;

export function makeScope(userId: string | null | undefined, businessId: string | null | undefined): Scope {
  return `${userId ?? "anon"}:${businessId ?? "none"}`;
}

/**
 * Temporary reference shown for a sale not yet confirmed by the server
 * (PRD §5.6). The server assigns the real transaction number on sync.
 */
export function deviceReference(localId: string): string {
  return `Device-${localId.replace(/-/g, "").slice(0, 4).toUpperCase()}`;
}

export type QueueOpStatus = "pending" | "syncing" | "failed" | "conflict";

export interface QueueOperation {
  /** Idempotency key — reused on every retry (PRD §8.3). */
  idempotency_key: string;
  scope: Scope;
  operation_type: SyncOperationType;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  status: QueueOpStatus;
  attempts: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export type LocalRecordStatus = "pending" | "synced" | "failed" | "conflict";

/** A sale created on this device (online or offline). */
export interface LocalSale {
  local_id: string;
  scope: Scope;
  idempotency_key: string;
  /** Business-local date YYYY-MM-DD. */
  sale_date: string;
  transaction_number: string | null;
  customer_name: string | null;
  total_amount: string;
  amount_paid: string;
  balance: string;
  currency_code: string;
  status: LocalRecordStatus;
  server_id?: string | null;
  error?: string | null;
  created_at: string;
  /** Full payload, so the record can be re-sent or displayed offline. */
  payload: Record<string, unknown>;
}

/** A payment recorded on this device. */
export interface LocalPayment {
  local_id: string;
  scope: Scope;
  sale_id: string;
  idempotency_key: string;
  amount: string;
  payment_method: string;
  status: LocalRecordStatus;
  server_id?: string | null;
  error?: string | null;
  created_at: string;
}

export interface SyncMeta {
  key: string;
  last_synced_at: string | null;
  cursor: string | null;
}

/** Storage abstraction — IndexedDB in production, in-memory in tests. */
export interface OfflineStorage {
  putOperation(op: QueueOperation): Promise<void>;
  getOperation(idempotencyKey: string): Promise<QueueOperation | undefined>;
  deleteOperation(idempotencyKey: string): Promise<void>;
  listOperations(scope: Scope): Promise<QueueOperation[]>;

  putLocalSale(sale: LocalSale): Promise<void>;
  getLocalSale(localId: string): Promise<LocalSale | undefined>;
  updateLocalSale(localId: string, patch: Partial<LocalSale>): Promise<void>;
  listLocalSales(scope: Scope): Promise<LocalSale[]>;

  putLocalPayment(payment: LocalPayment): Promise<void>;
  listLocalPayments(scope: Scope): Promise<LocalPayment[]>;
  updateLocalPayment(localId: string, patch: Partial<LocalPayment>): Promise<void>;

  getMeta(key: string): Promise<SyncMeta | undefined>;
  putMeta(meta: SyncMeta): Promise<void>;

  /** Cached read-models used for offline sale entry (recent customers, products). */
  putCachedList(scope: Scope, key: string, rows: unknown[]): Promise<void>;
  getCachedList(scope: Scope, key: string): Promise<unknown[]>;

  /** Remove every record belonging to a scope (logout / user switch). */
  clearScope(scope: Scope): Promise<void>;
  /** Remove everything (logout on a shared device). */
  clearAll(): Promise<void>;
}
