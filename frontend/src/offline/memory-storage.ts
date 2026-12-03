import type {
  LocalPayment,
  LocalSale,
  OfflineStorage,
  QueueOperation,
  Scope,
  SyncMeta,
} from "./types";

/**
 * In-memory OfflineStorage — used by unit tests (and as a safe fallback
 * when IndexedDB is unavailable, e.g. private browsing).
 */
export function createMemoryStorage(): OfflineStorage {
  const operations = new Map<string, QueueOperation>();
  const sales = new Map<string, LocalSale>();
  const payments = new Map<string, LocalPayment>();
  const meta = new Map<string, SyncMeta>();
  const cache = new Map<string, unknown[]>();

  const cacheKey = (scope: Scope, key: string) => `${scope}::${key}`;

  return {
    async putOperation(op) {
      operations.set(op.idempotency_key, { ...op });
    },
    async getOperation(key) {
      const op = operations.get(key);
      return op ? { ...op } : undefined;
    },
    async deleteOperation(key) {
      operations.delete(key);
    },
    async listOperations(scope) {
      return [...operations.values()].filter((o) => o.scope === scope).map((o) => ({ ...o }));
    },

    async putLocalSale(sale) {
      sales.set(sale.local_id, { ...sale });
    },
    async getLocalSale(localId) {
      const sale = sales.get(localId);
      return sale ? { ...sale } : undefined;
    },
    async updateLocalSale(localId, patch) {
      const existing = sales.get(localId);
      if (existing) sales.set(localId, { ...existing, ...patch, local_id: localId });
    },
    async listLocalSales(scope) {
      return [...sales.values()].filter((s) => s.scope === scope).map((s) => ({ ...s }));
    },

    async putLocalPayment(payment) {
      payments.set(payment.local_id, { ...payment });
    },
    async listLocalPayments(scope) {
      return [...payments.values()].filter((p) => p.scope === scope).map((p) => ({ ...p }));
    },
    async updateLocalPayment(localId, patch) {
      const existing = payments.get(localId);
      if (existing) payments.set(localId, { ...existing, ...patch, local_id: localId });
    },

    async getMeta(key) {
      const value = meta.get(key);
      return value ? { ...value } : undefined;
    },
    async putMeta(value) {
      meta.set(value.key, { ...value });
    },

    async putCachedList(scope, key, rows) {
      cache.set(cacheKey(scope, key), rows);
    },
    async getCachedList(scope, key) {
      return (cache.get(cacheKey(scope, key)) ?? []) as unknown[];
    },

    async clearScope(scope) {
      for (const [key, op] of operations) if (op.scope === scope) operations.delete(key);
      for (const [key, sale] of sales) if (sale.scope === scope) sales.delete(key);
      for (const [key, payment] of payments) if (payment.scope === scope) payments.delete(key);
      for (const key of [...cache.keys()]) if (key.startsWith(`${scope}::`)) cache.delete(key);
    },
    async clearAll() {
      operations.clear();
      sales.clear();
      payments.clear();
      meta.clear();
      cache.clear();
    },
  };
}
