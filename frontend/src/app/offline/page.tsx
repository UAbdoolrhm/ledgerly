import type { Metadata } from "next";
import { WifiOff } from "lucide-react";
import { brand } from "@/lib/brand";
import { Wordmark } from "@/components/logo";

export const metadata: Metadata = {
  title: "You're offline",
  robots: { index: false },
};

/**
 * Offline fallback served by the service worker when a page was never
 * cached (PRD §8.1). Sales recorded while offline are unaffected — they
 * live in IndexedDB and sync when connectivity returns.
 */
export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[var(--bg)] px-6 text-center">
      <Wordmark size={32} />
      <div className="mt-8 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--warning-soft, rgba(233,162,59,0.14))]">
        <WifiOff className="h-8 w-8 text-[var(--warning)]" aria-hidden />
      </div>
      <h1 className="mt-5 text-xl font-bold tracking-tight text-[var(--text)]">
        You&apos;re offline
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-secondary)]">
        This page isn&apos;t available without a connection. Pages you&apos;ve
        opened before still work — and sales you record now are saved on this
        device and backed up automatically once you&apos;re back online.
      </p>
      <a
        href="/dashboard"
        className="mt-6 inline-flex h-11 items-center rounded-[var(--radius-control)] bg-[var(--green)] px-6 text-sm font-semibold text-white transition hover:opacity-90"
      >
        Try again
      </a>
      <p className="mt-6 text-[13px] text-[var(--text-secondary)]">
        {brand.name} · {brand.tagline}
      </p>
    </div>
  );
}
