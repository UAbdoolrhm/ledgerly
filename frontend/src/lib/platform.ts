/**
 * Install guidance and device storage (PRD §4.6 Screen 13, §8.2, §8.6).
 *
 * Ledgerly ships only as a PWA: Android/desktop Chromium can show the
 * browser's install prompt; iPhone/iPad never do, so users are shown the
 * Share → Add to Home Screen steps instead.
 */

export type InstallPlatform =
  | "installed" // already running from the home screen / as an app
  | "ios-safari"
  | "ios-other" // Chrome, Firefox or an in-app browser (WhatsApp, Instagram) on iOS
  | "android"
  | "desktop"
  | "other";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia?.("(display-mode: standalone)").matches === true;
}

export function detectPlatform(userAgent = typeof navigator === "undefined" ? "" : navigator.userAgent): InstallPlatform {
  if (isStandalone()) return "installed";
  const ua = userAgent;
  // iPadOS 13+ reports itself as a Mac; touch support gives it away.
  const isIPadOS =
    /Macintosh/.test(ua) && typeof navigator !== "undefined" && (navigator.maxTouchPoints ?? 0) > 1;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || isIPadOS;
  if (isIOS) {
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|FBAN|FBAV|Instagram|WhatsApp|Line\//.test(ua);
    return otherBrowser ? "ios-other" : "ios-safari";
  }
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}

// ---- Install prompt (Chromium only) --------------------------------------
// The event fires once, early, and must be kept until the user taps Install.

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

export function captureInstallPrompt(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
  });
}

export function canPromptInstall(): boolean {
  return deferredPrompt !== null;
}

export function onInstallPromptChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const event = deferredPrompt;
  deferredPrompt = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  listeners.forEach((fn) => fn());
  return outcome;
}

// ---- Persistent storage ---------------------------------------------------

export interface StorageStatus {
  supported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
}

/**
 * Ask the browser not to clear Ledgerly's offline data under storage
 * pressure (or, on Safari, after days without a visit). Browsers may grant
 * this silently, ask, or refuse; installed apps are granted more often.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getStorageStatus(): Promise<StorageStatus> {
  if (typeof navigator === "undefined" || !navigator.storage) {
    return { supported: false, persisted: false, usageBytes: null, quotaBytes: null };
  }
  let persisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    persisted = (await navigator.storage.persisted?.()) ?? false;
  } catch {
    /* ignore */
  }
  try {
    const estimate = await navigator.storage.estimate?.();
    usageBytes = estimate?.usage ?? null;
    quotaBytes = estimate?.quota ?? null;
  } catch {
    /* ignore */
  }
  return { supported: Boolean(navigator.storage.persist), persisted, usageBytes, quotaBytes };
}

// ---- Install-guide dismissal (a UI preference, not sensitive) ---------------

const DISMISS_KEY = "ledgerly:install-guide-dismissed";

export function installGuideDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissInstallGuide(): void {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* private mode */
  }
}
