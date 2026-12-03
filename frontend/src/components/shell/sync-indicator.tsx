"use client";

import { WifiOff, RefreshCw, CloudCheck, CloudAlert } from "lucide-react";
import { useSync } from "@/hooks/use-sync";
import { timeAgo } from "@/lib/dates";
import { cn } from "@/lib/cn";

/**
 * Compact online/offline + sync state for the top bar (PRD §8.5).
 * Full detail lives in the More sheet and the sync banner.
 */
export function SyncIndicator({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { online, syncing, pendingCount, lastSyncedAt, actionRequired, syncNow } = useSync();

  if (!online) {
    return (
      <span
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--warning-soft)] px-3 text-[12px] font-semibold text-[var(--warning)]",
          className,
        )}
        title="You're offline — records will be saved on this device"
      >
        <WifiOff className="h-3.5 w-3.5" aria-hidden />
        Offline
      </span>
    );
  }

  if (syncing) {
    return (
      <span
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--info-soft)] px-3 text-[12px] font-semibold text-[var(--info)]",
          className,
        )}
        role="status"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden />
        Syncing
      </span>
    );
  }

  if (actionRequired || pendingCount > 0) {
    return (
      <button
        type="button"
        onClick={() => void syncNow()}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--warning-soft)] px-3 text-[12px] font-semibold text-[var(--warning)] hover:brightness-97",
          className,
        )}
        title="Some records are only saved on this device — tap to back them up"
      >
        <CloudAlert className="h-3.5 w-3.5" aria-hidden />
        {pendingCount > 0 ? `${pendingCount} to back up` : "Sync failed"}
      </button>
    );
  }

  if (compact) return null;

  return (
    <span
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--muted)] px-3 text-[12px] font-medium text-[var(--text-secondary)]",
        className,
      )}
      title={lastSyncedAt ? `Last backed up ${timeAgo(lastSyncedAt)}` : "Not backed up yet"}
    >
      <CloudCheck className="h-3.5 w-3.5 text-[var(--success)]" aria-hidden />
      {lastSyncedAt ? `Backed up ${timeAgo(lastSyncedAt)}` : "Backed up"}
    </span>
  );
}
