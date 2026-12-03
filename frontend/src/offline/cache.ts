import { idbStorage } from "./idb";
import type { OfflineStorage, Scope } from "./types";

/**
 * Cached read-models for offline sale entry (PRD §8.2):
 * recent customers and the products needed to fill sale items.
 * Scoped per user+business so logout never leaks data across accounts.
 */

const CUSTOMERS_KEY = "customers";
const PRODUCTS_KEY = "products";

let storage: OfflineStorage = idbStorage;

/** Test hook — swap the backing store. */
export function setCacheStorage(next: OfflineStorage | null): void {
  storage = next ?? idbStorage;
}

export async function cacheCustomers(scope: Scope, rows: unknown[]): Promise<void> {
  await storage.putCachedList(scope, CUSTOMERS_KEY, rows);
}

export async function readCachedCustomers<T>(scope: Scope): Promise<T[]> {
  return (await storage.getCachedList(scope, CUSTOMERS_KEY)) as T[];
}

export async function cacheProducts(scope: Scope, rows: unknown[]): Promise<void> {
  await storage.putCachedList(scope, PRODUCTS_KEY, rows);
}

export async function readCachedProducts<T>(scope: Scope): Promise<T[]> {
  return (await storage.getCachedList(scope, PRODUCTS_KEY)) as T[];
}
