"use client";

import Link from "next/link";
import { LogOut, RefreshCw } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { brand } from "@/lib/brand";
import { Sheet } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { SECONDARY_NAV } from "./nav-items";

/** Mobile "More" sheet (PRD §3.1) with sync status and sign out. */
export function MoreSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { signOut, user, business } = useAuth();
  const { pendingCount, syncing, online, lastSyncedAt, syncNow, actionRequired } = useSync();

  return (
    <Sheet open={open} onClose={onClose} title="More">
      <nav aria-label="More destinations" className="space-y-1">
        {SECONDARY_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={onClose}
            className="flex min-h-[48px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-[15px] font-medium text-[var(--text)] hover:bg-[var(--muted)]"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--muted)] text-[var(--text-secondary)]">
              <item.icon className="h-4.5 w-4.5" aria-hidden />
            </span>
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Sync status — saved on device vs backed up (PRD §8.5) */}
      <div className="mt-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--muted)] p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-[var(--text)]">
            {!online ? "Offline" : syncing ? "Syncing…" : pendingCount > 0 ? "Waiting to back up" : "All backed up"}
          </p>
          {!online ? (
            <Badge tone="warning" dot>Offline</Badge>
          ) : pendingCount > 0 ? (
            <Badge tone="warning" dot>
              {pendingCount} pending
            </Badge>
          ) : (
            <Badge tone="success" dot>Synced</Badge>
          )}
        </div>
        <p className="mt-1.5 text-[13px] text-[var(--text-secondary)]">
          {pendingCount > 0
            ? "Some records are saved on this device only. We'll back them up to the server automatically."
            : `Last backup: ${lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "not yet"}`}
        </p>
        {(actionRequired || pendingCount > 0) && (
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncing || !online}
            className="mt-3 inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] disabled:opacity-50"
          >
            <RefreshCw className={syncing ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
            {syncing ? "Syncing…" : "Try syncing now"}
          </button>
        )}
      </div>

      <div className="mt-4 rounded-[var(--radius-card)] border border-[var(--border)] p-4">
        <p className="text-sm font-semibold text-[var(--text)]">{business?.name ?? brand.name}</p>
        <p className="mt-0.5 truncate text-[13px] text-[var(--text-secondary)]">
          {user?.full_name} · {user?.email}
        </p>
        <button
          type="button"
          onClick={() => {
            onClose();
            void signOut();
          }}
          className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] text-sm font-semibold text-[var(--error)] hover:bg-[var(--error-soft)]"
        >
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </div>

      <p className="mt-4 text-center text-[12px] text-[var(--text-secondary)]">
        {brand.name} · {brand.tagline}
      </p>
    </Sheet>
  );
}
