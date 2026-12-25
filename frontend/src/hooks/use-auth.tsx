"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { authService } from "@/services/auth";
import { businessService } from "@/services/businesses";
import { SESSION_EXPIRED_EVENT } from "@/services/client";
import { idbStorage } from "@/offline/idb";
import { getQueue } from "@/offline/queue";
import { makeScope } from "@/offline/types";
import { clearIdentity, loadIdentity, saveIdentity } from "@/offline/identity";
import { ApiError } from "@/services/client";
import type { AuthMe, Business, LoginInput, RegisterInput, User } from "@/types/api";

interface AuthContextValue {
  user: User | null;
  business: Business | null;
  /** True while the initial session probe is in flight. */
  loading: boolean;
  /** Non-fatal probe error (e.g. server unreachable). */
  error: string | null;
  /**
   * True when the server could not be reached at start-up and the app is
   * running on the identity last saved on this device (offline mode).
   */
  offlineSession: boolean;
  signIn: (input: LoginInput) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<void>;
  signOut: () => Promise<void>;
  /** Re-read /auth/me + current business. */
  refresh: () => Promise<void>;
  setBusiness: (business: Business | null) => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

function extractUser(payload: AuthMe | null): User | null {
  if (!payload) return null;
  if ("user" in payload && payload.user) return payload.user;
  return (payload as unknown as User) ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<User | null>(null);
  const [business, setBusinessState] = React.useState<Business | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [offlineSession, setOfflineSession] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const me = await authService.me();
      setUser(extractUser(me));
      setError(null);
      setOfflineSession(false);
      if (me) {
        try {
          const current = await businessService.current();
          setBusinessState(current);
        } catch {
          // Business probe failure shouldn't lock the user out of auth pages.
          setBusinessState(null);
        }
      } else {
        setBusinessState(null);
      }
    } catch (err) {
      // Network failure on boot: keep the user where they are, surface the error.
      setError(err instanceof Error ? err.message : "Could not verify your session.");
      // Offline start (Journey F): continue as the last user who signed in on
      // this device so sales can still be recorded. The server re-checks the
      // session when the connection returns.
      if (err instanceof ApiError && err.isUnreachable) {
        const cached = await loadIdentity().catch(() => null);
        if (cached) {
          setUser(cached.user);
          setBusinessState(cached.business);
          setOfflineSession(true);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  // Keep the device's copy of the identity current (used only for offline starts).
  React.useEffect(() => {
    if (user && business && !offlineSession) void saveIdentity(user, business).catch(() => undefined);
  }, [user, business, offlineSession]);

  // Back online after an offline start: confirm the session with the server.
  React.useEffect(() => {
    if (!offlineSession) return;
    const onOnline = () => void refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [offlineSession, refresh]);

  // Session expired (401 from any request) — sign out locally and bounce to login.
  React.useEffect(() => {
    const onExpired = () => {
      // Queued offline records are NOT touched here: they stay on the device
      // and sync after the same user signs in again (PRD §8.4).
      setUser(null);
      setBusinessState(null);
      setOfflineSession(false);
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        router.replace("/login?expired=1");
      }
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [router]);

  const signIn = React.useCallback(
    async (input: LoginInput) => {
      const me = await authService.login(input);
      setUser(extractUser(me));
      const current = await businessService.current().catch(() => null);
      setBusinessState(current);
      setError(null);
    },
    [],
  );

  const signUp = React.useCallback(async (input: RegisterInput) => {
    const me = await authService.register(input);
    setUser(extractUser(me));
    const current = await businessService.current().catch(() => null);
    setBusinessState(current);
    setError(null);
  }, []);

  const signOut = React.useCallback(async () => {
    // PRD §8.2: logout must not leave this business's cached data on a
    // shared device. Anything not yet backed up is surfaced first so a
    // sale is never discarded silently.
    try {
      const scope = makeScope(user?.id, business?.id);
      // Every queued entry is unsynced (confirmed ones are deleted), so the
      // queue length IS the number of transactions not yet on the server.
      const pending = (await getQueue().list(scope)).length;
      if (pending > 0) {
        const discard = window.confirm(
          `You have ${pending} transaction${pending === 1 ? "" : "s"} not yet backed up to the server.\n\n` +
            "Signing out now will discard them from this device. Cancel to keep them and try syncing first.",
        );
        if (!discard) return;
      }
      await idbStorage.clearScope(scope);
      await clearIdentity();
      // Also drop service-worker page/asset caches so another account on a
      // shared device can never re-open this business's cached pages offline.
      if (typeof caches !== "undefined") {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch {
      /* storage unavailable — continue signing out */
    }
    try {
      await authService.logout();
    } catch {
      /* session may already be gone */
    }
    setUser(null);
    setBusinessState(null);
    router.replace("/login");
  }, [router, user, business]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      business,
      loading,
      error,
      offlineSession,
      signIn,
      signUp,
      signOut,
      refresh,
      setBusiness: setBusinessState,
    }),
    [user, business, loading, error, offlineSession, signIn, signUp, signOut, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within <AuthProvider>");
  return context;
}
