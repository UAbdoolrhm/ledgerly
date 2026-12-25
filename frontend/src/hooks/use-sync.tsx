"use client";

import * as React from "react";
import { useAuth } from "./use-auth";
import { useBusinessSettings } from "./use-business-settings";
import { useToast } from "@/components/ui/toast";
import { getSyncEngine, type SyncState } from "@/offline/sync-engine";
import { makeScope } from "@/offline/types";
import { requestPersistentStorage } from "@/lib/platform";

interface SyncContextValue {
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  actionRequired: boolean;
  /** Sync paused because the session expired; records are kept until sign-in. */
  sessionExpired: boolean;
  /** Manually trigger a sync run (retry button). */
  syncNow: () => Promise<boolean>;
  /** Refresh counts after a local write. */
  refreshCounts: () => Promise<void>;
}

const SyncContext = React.createContext<SyncContextValue | null>(null);

const INITIAL: SyncState = {
  syncing: false,
  pendingCount: 0,
  failedCount: 0,
  conflictCount: 0,
  lastSyncedAt: null,
  lastError: null,
  actionRequired: false,
  sessionExpired: false,
};

/**
 * Connectivity + sync status for the whole app (PRD §8.5).
 * Runs the sync engine on mount, on connectivity return and on demand.
 */
export function SyncProvider({ children }: { children: React.ReactNode }) {
  const { user, business } = useAuth();
  const { toast } = useToast();
  const { settings } = useBusinessSettings(Boolean(user));
  const [online, setOnline] = React.useState(true);
  const [state, setState] = React.useState<SyncState>(INITIAL);
  const engine = React.useMemo(() => getSyncEngine(), []);
  const scope = makeScope(user?.id, business?.id);
  const signedIn = Boolean(user);

  React.useEffect(() => {
    setOnline(navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  React.useEffect(() => engine.subscribe(setState), [engine]);

  const syncNow = React.useCallback(async () => {
    if (!signedIn) return false;
    return engine.runSync(scope);
  }, [engine, scope, signedIn]);

  // Ask the browser to keep offline records (PRD §8.2). Silent where granted
  // automatically; Settings → Device storage shows the result.
  React.useEffect(() => {
    if (signedIn) void requestPersistentStorage();
  }, [signedIn]);

  // Initial sync when signed in.
  React.useEffect(() => {
    if (!signedIn) return;
    void engine.refresh(scope);
    void engine.runSync(scope);
  }, [engine, scope, signedIn]);

  // Sync when the app returns to the foreground (iOS has no Background Sync, PRD §8.6).
  React.useEffect(() => {
    if (!signedIn) return;
    const onVisible = () => {
      if (document.visibilityState === "visible" && navigator.onLine) void engine.runSync(scope);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [engine, scope, signedIn]);

  // Sync when connectivity returns.
  React.useEffect(() => {
    if (!online || !signedIn) return;
    const timer = setTimeout(() => void engine.runSync(scope), 400);
    return () => clearTimeout(timer);
  }, [online, signedIn, engine, scope]);

  const refreshCounts = React.useCallback(() => engine.refresh(scope), [engine, scope]);

  // Notification preference (PRD Screen 12): tell the user when everything
  // queued offline has been backed up. Respects settings.notification_preferences.
  const prevPending = React.useRef(0);
  const notifySync = settings?.notification_preferences?.sync_completed !== false;
  React.useEffect(() => {
    const wasWaiting = prevPending.current > 0;
    const isClear = state.pendingCount === 0 && !state.syncing;
    const syncedNow = state.lastSyncedAt !== null;
    prevPending.current = state.pendingCount;
    if (wasWaiting && isClear && syncedNow && notifySync) {
      toast({
        title: "All backed up",
        description: "Your offline transactions are safely on the server.",
        tone: "success",
      });
    }
  }, [state.pendingCount, state.syncing, state.lastSyncedAt, notifySync, toast]);

  const value = React.useMemo<SyncContextValue>(
    () => ({
      online,
      syncing: state.syncing,
      pendingCount: state.pendingCount,
      failedCount: state.failedCount,
      conflictCount: state.conflictCount,
      lastSyncedAt: state.lastSyncedAt,
      lastError: state.lastError,
      actionRequired: state.actionRequired,
      sessionExpired: state.sessionExpired,
      syncNow,
      refreshCounts,
    }),
    [online, state, syncNow, refreshCounts],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const context = React.useContext(SyncContext);
  if (!context) throw new Error("useSync must be used within <SyncProvider>");
  return context;
}
