import { idbStorage } from "./idb";
import type { OfflineStorage } from "./types";
import type { Business, User } from "@/types/api";

/**
 * Last signed-in identity on this device (PRD §8.2, Journey F).
 *
 * When the app is opened with no connection, the session probe cannot reach
 * the server. Without this, the app would treat the user as signed out and
 * offline sale entry would be impossible after a phone restart.
 *
 * Only non-secret profile data is kept (no tokens — the session stays in the
 * httpOnly cookie). It is removed on sign-out, so a shared device never opens
 * another person's business offline.
 */
export interface CachedIdentity {
  user: User;
  business: Business;
  saved_at: string;
}

const SCOPE = "device";
const KEY = "identity";

export async function saveIdentity(
  user: User,
  business: Business,
  storage: OfflineStorage = idbStorage,
): Promise<void> {
  const row: CachedIdentity = { user, business, saved_at: new Date().toISOString() };
  await storage.putCachedList(SCOPE, KEY, [row]);
}

export async function loadIdentity(
  storage: OfflineStorage = idbStorage,
): Promise<CachedIdentity | null> {
  const rows = (await storage.getCachedList(SCOPE, KEY)) as CachedIdentity[];
  const row = rows[0];
  return row && row.user && row.business ? row : null;
}

export async function clearIdentity(storage: OfflineStorage = idbStorage): Promise<void> {
  await storage.putCachedList(SCOPE, KEY, []);
}
