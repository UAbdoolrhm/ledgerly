"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Moon, Sun, RefreshCw, WifiOff, CloudAlert } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { useTheme } from "@/hooks/use-theme";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { BottomNav } from "./bottom-nav";
import { MoreSheet } from "./more-sheet";
import { Sidebar } from "./sidebar";
import { SyncIndicator } from "./sync-indicator";
import { pageTitleFor } from "./nav-items";

/**
 * Authenticated app shell: route protection, responsive navigation
 * (mobile bottom nav + desktop sidebar) and global sync banners.
 *
 * Route protection is client-side because the session lives in an
 * httpOnly cookie the server components cannot validate without an
 * API round-trip; every data page additionally fails safely when
 * the API returns 401.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, business, loading } = useAuth();
  const { pendingCount } = useSync();
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const guarded = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (loading) return;
    if (!user) {
      if (guarded.current !== pathname) {
        guarded.current = pathname;
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      }
    } else if (!business) {
      if (guarded.current !== "onboarding") {
        guarded.current = "onboarding";
        router.replace("/onboarding");
      }
    }
  }, [loading, user, business, pathname, router]);

  if (loading || !user || !business) {
    return <ShellSkeleton />;
  }

  return (
    <div className="flex min-h-dvh bg-[var(--bg)]">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar title={pageTitleFor(pathname)} />
        <SyncBanner />

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-4 sm:px-6 lg:mx-0 lg:px-8 lg:pb-12 lg:pt-6">
          {children}
        </main>

        <BottomNav onOpenMore={() => setMoreOpen(true)} pendingBadge={pendingCount} />
        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      </div>
    </div>
  );
}

function MobileTopBar({ title }: { title: string }) {
  const { business, user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { pendingCount } = useSync();

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface)]/95 px-4 backdrop-blur lg:hidden">
      <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
        <Logo size={28} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold leading-tight text-[var(--text)]">
            {title || business?.name || brand.name}
          </span>
          <span className="block truncate text-[11px] leading-tight text-[var(--text-secondary)]">
            {title ? business?.name : user?.full_name}
          </span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-2">
        <SyncIndicator compact />
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--muted)] hover:text-[var(--text)]"
        >
          {theme === "dark" ? <Sun className="h-4.5 w-4.5" aria-hidden /> : <Moon className="h-4.5 w-4.5" aria-hidden />}
        </button>
        <span
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--navy-soft)] text-[12px] font-bold text-white dark:bg-[var(--muted-strong)] dark:text-[var(--text)]"
          aria-hidden
        >
          {(user?.full_name ?? "?").trim().charAt(0).toUpperCase()}
        </span>
      </div>
      {/* pending count is surfaced by the More badge; keep an SR hint here */}
      <span className="sr-only">
        {pendingCount > 0 ? `${pendingCount} records waiting to be backed up` : ""}
      </span>
    </header>
  );
}

/**
 * Global offline / sync-failed banner (PRD §8.5) — plain language,
 * actionable retry, shown above page content on every screen.
 */
export function SyncBanner() {
  const {
    online,
    actionRequired,
    pendingCount,
    failedCount,
    conflictCount,
    syncing,
    syncNow,
    lastError,
    sessionExpired,
  } = useSync();

  if (online && !actionRequired && pendingCount === 0) return null;

  const retry = (
    <button
      type="button"
      onClick={() => void syncNow()}
      disabled={syncing || !online}
      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] border border-current px-3 text-[13px] font-semibold disabled:opacity-50"
    >
      <RefreshCw className={syncing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden />
      {syncing ? "Syncing…" : "Retry"}
    </button>
  );

  if (!online) {
    return (
      <div
        role="status"
        className="no-print mx-4 mt-3 flex items-center gap-3 rounded-[var(--radius-control)] border border-transparent bg-[var(--warning-soft)] px-4 py-3 text-[13px] font-medium text-[var(--warning)] sm:mx-6 lg:mx-8"
      >
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1">
          You&apos;re offline. New records are saved on this device and will be backed up when you reconnect
          {pendingCount > 0 ? ` (${pendingCount} waiting)` : ""}.
        </span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="no-print mx-4 mt-3 flex items-center gap-3 rounded-[var(--radius-control)] border border-transparent bg-[var(--error-soft)] px-4 py-3 text-[13px] font-medium text-[var(--error)] sm:mx-6 lg:mx-8"
    >
      <CloudAlert className="h-4 w-4 shrink-0" aria-hidden />
      <span className="flex-1">
        {sessionExpired
          ? "Your sign-in has expired. Sign in again to back up the records saved on this device — they are safe."
          : conflictCount > 0
          ? `${conflictCount} record${conflictCount > 1 ? "s" : ""} need${conflictCount > 1 ? "" : "s"} your attention.`
          : failedCount > 0
            ? `${failedCount} record${failedCount > 1 ? "s" : ""} couldn't be backed up. They're still safe on this device.`
            : lastError || "Some records are waiting to be backed up."}
      </span>
      {conflictCount > 0 && !sessionExpired ? (
        <Link
          href="/settings#device-storage"
          className="inline-flex h-9 shrink-0 items-center rounded-[var(--radius-control)] border border-current px-3 text-[13px] font-semibold"
        >
          Review
        </Link>
      ) : (
        retry
      )}
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh bg-[var(--bg)]">
      <div className="hidden w-[248px] shrink-0 border-r border-[var(--border)] bg-[var(--surface)] p-4 lg:block">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="mt-6 h-11 w-full" />
        <div className="mt-6 space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
      <div className="flex-1 p-4 sm:p-6 lg:p-8">
        <Skeleton className="h-8 w-44" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-[var(--radius-card)]" />
          ))}
        </div>
        <Skeleton className="mt-6 h-64 w-full rounded-[var(--radius-card)]" />
      </div>
    </div>
  );
}

/** Page header used across desktop and mobile pages. */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{description}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
