import { openDB, type IDBPDatabase } from "idb";
import type {
  LocalPayment,
  LocalSale,
  OfflineStorage,
  QueueOperation,
  Scope,
  SyncMeta,
} from "./types";

const DB_NAME = "ledgerly";
const DB_VERSION = 2;

const STORE_OPERATIONS = "sync_queue";
const STORE_LOCAL_SALES = "local_sales";
const STORE_LOCAL_PAYMENTS = "local_payments";
const STORE_META = "sync_meta";
const STORE_CACHE = "cache";

let dbPromise: Promise<IDBPDatabase> | null = null;

function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(STORE_OPERATIONS)) {
          const ops = database.createObjectStore(STORE_OPERATIONS, { keyPath: "idempotency_key" });
          ops.createIndex("scope", "scope");
          ops.createIndex("status", "status");
        }
        if (!database.objectStoreNames.contains(STORE_LOCAL_SALES)) {
          const sales = database.createObjectStore(STORE_LOCAL_SALES, { keyPath: "local_id" });
          sales.createIndex("scope", "scope");
          sales.createIndex("status", "status");
        }
        if (!database.objectStoreNames.contains(STORE_LOCAL_PAYMENTS)) {
          const payments = database.createObjectStore(STORE_LOCAL_PAYMENTS, { keyPath: "local_id" });
          payments.createIndex("scope", "scope");
        }
        if (!database.objectStoreNames.contains(STORE_META)) {
          database.createObjectStore(STORE_META, { keyPath: "key" });
        }
        if (!database.objectStoreNames.contains(STORE_CACHE)) {
          const cache = database.createObjectStore(STORE_CACHE, { keyPath: ["scope", "key"] });
          cache.createIndex("scope", "scope");
        }
      },
    });
  }
  return dbPromise;
}

async function byScope<T>(store: string, scope: Scope): Promise<T[]> {
  const database = await db();
  return (await database.getAllFromIndex(store, "scope", scope)) as T[];
}

/** IndexedDB-backed offline storage (PRD §8.2). */
export const idbStorage: OfflineStorage = {
  async putOperation(op: QueueOperation) {
    const database = await db();
    await database.put(STORE_OPERATIONS, op);
  },

  async getOperation(idempotencyKey: string) {
    const database = await db();
    return (await database.get(STORE_OPERATIONS, idempotencyKey)) as QueueOperation | undefined;
  },

  async deleteOperation(idempotencyKey: string) {
    const database = await db();
    await database.delete(STORE_OPERATIONS, idempotencyKey);
  },

  async listOperations(scope: Scope) {
    return byScope<QueueOperation>(STORE_OPERATIONS, scope);
  },

  async putLocalSale(sale: LocalSale) {
    const database = await db();
    await database.put(STORE_LOCAL_SALES, sale);
  },

  async getLocalSale(localId: string) {
    const database = await db();
    return (await database.get(STORE_LOCAL_SALES, localId)) as LocalSale | undefined;
  },

  async updateLocalSale(localId: string, patch: Partial<LocalSale>) {
    const database = await db();
    const existing = (await database.get(STORE_LOCAL_SALES, localId)) as LocalSale | undefined;
    if (!existing) return;
    await database.put(STORE_LOCAL_SALES, { ...existing, ...patch, local_id: localId });
  },

  async listLocalSales(scope: Scope) {
    return byScope<LocalSale>(STORE_LOCAL_SALES, scope);
  },

  async putLocalPayment(payment: LocalPayment) {
    const database = await db();
    await database.put(STORE_LOCAL_PAYMENTS, payment);
  },

  async listLocalPayments(scope: Scope) {
    return byScope<LocalPayment>(STORE_LOCAL_PAYMENTS, scope);
  },

  async updateLocalPayment(localId: string, patch: Partial<LocalPayment>) {
    const database = await db();
    const existing = (await database.get(STORE_LOCAL_PAYMENTS, localId)) as LocalPayment | undefined;
    if (!existing) return;
    await database.put(STORE_LOCAL_PAYMENTS, { ...existing, ...patch, local_id: localId });
  },

  async getMeta(key: string) {
    const database = await db();
    return (await database.get(STORE_META, key)) as SyncMeta | undefined;
  },

  async putMeta(meta: SyncMeta) {
    const database = await db();
    await database.put(STORE_META, meta);
  },

  async putCachedList(scope: Scope, key: string, rows: unknown[]) {
    const database = await db();
    await database.put(STORE_CACHE, { scope, key, rows, updated_at: new Date().toISOString() });
  },

  async getCachedList(scope: Scope, key: string) {
    const database = await db();
    const entry = (await database.get(STORE_CACHE, [scope, key])) as
      | { rows: unknown[] }
      | undefined;
    return entry?.rows ?? [];
  },

  async clearScope(scope: Scope) {
    const database = await db();
    for (const store of [STORE_OPERATIONS, STORE_LOCAL_SALES, STORE_LOCAL_PAYMENTS, STORE_CACHE]) {
      const keys = await database.getAllKeysFromIndex(store, "scope", scope);
      const tx = database.transaction(store, "readwrite");
      await Promise.all(keys.map((k) => tx.store.delete(k)));
      await tx.done;
    }
  },

  async clearAll() {
    const database = await db();
    for (const store of [STORE_OPERATIONS, STORE_LOCAL_SALES, STORE_LOCAL_PAYMENTS, STORE_META, STORE_CACHE]) {
      await database.clear(store);
    }
  },
};

/** Reset the cached connection (tests / logout hardening). */
export function closeIdb(): void {
  dbPromise = null;
}
