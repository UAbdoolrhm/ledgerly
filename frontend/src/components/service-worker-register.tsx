"use client";

import * as React from "react";
import { captureInstallPrompt } from "@/lib/platform";

// Capture Chromium's one-time install prompt as early as possible (PRD §8.6).
if (typeof window !== "undefined") captureInstallPrompt();

/**
 * Registers the service worker and surfaces the "new version available"
 * flow (PRD §8.1). The SW posts { type: "NEW_VERSION" } when a new
 * version is waiting; we show a banner and reload on user action.
 */
export function ServiceWorkerRegister() {
  const [waiting, setWaiting] = React.useState<ServiceWorker | null>(null);

  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // In `next dev` chunk URLs are not content-hashed, so the cache-first
    // worker would keep serving old code after every edit. Skip it in dev
    // (and remove any left over) unless explicitly enabled for offline testing.
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_SW_IN_DEV !== "1") {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => undefined);
      return;
    }
    // Next.js serves a generated sw in production; our custom SW lives at /sw.js.
    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        if (registration.waiting) setWaiting(registration.waiting);

        const onUpdateFound = () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              setWaiting(installing);
            }
          });
        };

        registration.addEventListener("updatefound", onUpdateFound);

        const onControllerChange = () => {
          // New version took over — reload once to get fresh assets.
          if (sessionStorage.getItem("ledgerly:sw-reloading")) return;
          sessionStorage.setItem("ledgerly:sw-reloading", "1");
          window.location.reload();
        };
        navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

        return () => {
          registration.removeEventListener("updatefound", onUpdateFound);
          navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
        };
      } catch {
        /* SW registration failure must never break the app. */
      }
    };
    void register();
  }, []);

  const applyUpdate = React.useCallback(() => {
    waiting?.postMessage({ type: "SKIP_WAITING" });
    setWaiting(null);
  }, [waiting]);

  if (!waiting) return null;

  return (
    <div
      role="status"
      className="no-print fixed inset-x-3 bottom-24 z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:max-w-sm"
    >
      <div className="flex items-center gap-3 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[var(--shadow-pop)]">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[var(--text)]">New version available</p>
          <p className="text-[13px] text-[var(--text-secondary)]">Reload to get the latest Ledgerly.</p>
        </div>
        <button
          type="button"
          onClick={applyUpdate}
          className="h-10 shrink-0 rounded-[var(--radius-control)] bg-[var(--green)] px-4 text-sm font-semibold text-white"
        >
          Reload
        </button>
      </div>
    </div>
  );
}
