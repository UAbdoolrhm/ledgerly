"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, Download, MoreVertical, Share, SquarePlus, X } from "lucide-react";
import {
  canPromptInstall,
  detectPlatform,
  dismissInstallGuide,
  installGuideDismissed,
  onInstallPromptChange,
  promptInstall,
  type InstallPlatform,
} from "@/lib/platform";
import { brand } from "@/lib/brand";
import { Button } from "@/components/ui/button";

function usePlatform(): InstallPlatform | null {
  const [platform, setPlatform] = React.useState<InstallPlatform | null>(null);
  React.useEffect(() => setPlatform(detectPlatform()), []);
  return platform;
}

function useCanPrompt(): boolean {
  const [can, setCan] = React.useState(false);
  React.useEffect(() => {
    setCan(canPromptInstall());
    return onInstallPromptChange(() => setCan(canPromptInstall()));
  }, []);
  return can;
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--green-soft,var(--muted))] text-[13px] font-semibold text-[var(--green)]">
        {n}
      </span>
      <span className="pt-0.5 text-sm leading-relaxed text-[var(--text)]">{children}</span>
    </li>
  );
}

/**
 * Platform-aware install instructions (PRD §4.6 Screen 13, Journey H).
 * No app store is involved on any platform.
 */
export function InstallGuide() {
  const platform = usePlatform();
  const canPrompt = useCanPrompt();
  const [installing, setInstalling] = React.useState(false);

  if (!platform) return null;

  if (platform === "installed") {
    return (
      <div className="flex items-start gap-3 rounded-[var(--radius-control)] bg-[var(--success-soft)] px-4 py-3 text-sm text-[var(--success)]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>{brand.name} is installed on this device. Open it from your home screen.</span>
      </div>
    );
  }

  if (platform === "ios-safari") {
    return (
      <div className="space-y-3">
        <ol className="space-y-3">
          <Step n={1}>
            Tap the <strong>Share</strong> button <Share className="inline h-4 w-4 align-text-bottom" aria-label="Share icon" /> at
            the bottom of Safari (top right on iPad).
          </Step>
          <Step n={2}>
            Scroll down and tap <strong>Add to Home Screen</strong>{" "}
            <SquarePlus className="inline h-4 w-4 align-text-bottom" aria-hidden />.
          </Step>
          <Step n={3}>
            Tap <strong>Add</strong>. {brand.name} appears on your home screen like any other app.
          </Step>
        </ol>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Open {brand.name} from the new icon and sign in once more — the installed app keeps its own sign-in,
          separate from Safari. After that it works offline too.
        </p>
      </div>
    );
  }

  if (platform === "ios-other") {
    return (
      <div className="space-y-2 text-sm text-[var(--text)]">
        <p>
          To install {brand.name} on an iPhone or iPad, open this page in <strong>Safari</strong>:
        </p>
        <ol className="space-y-3">
          <Step n={1}>Copy this page&apos;s address (or tap the menu and choose &ldquo;Open in Safari&rdquo; if offered).</Step>
          <Step n={2}>Paste it into Safari, then follow the Share → Add to Home Screen steps shown there.</Step>
        </ol>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Links opened inside WhatsApp or other apps can&apos;t be installed from there.
        </p>
      </div>
    );
  }

  // Android / desktop / other
  return (
    <div className="space-y-3">
      {canPrompt ? (
        <Button
          loading={installing}
          icon={<Download className="h-4 w-4" aria-hidden />}
          onClick={async () => {
            setInstalling(true);
            try {
              await promptInstall();
            } finally {
              setInstalling(false);
            }
          }}
        >
          Install {brand.name}
        </Button>
      ) : (
        <ol className="space-y-3">
          {platform === "android" ? (
            <>
              <Step n={1}>
                Open this page in <strong>Chrome</strong> and tap the menu{" "}
                <MoreVertical className="inline h-4 w-4 align-text-bottom" aria-label="three-dot menu" />.
              </Step>
              <Step n={2}>
                Tap <strong>Install app</strong> (or <strong>Add to Home screen</strong>), then <strong>Install</strong>.
              </Step>
            </>
          ) : (
            <>
              <Step n={1}>
                In Chrome or Edge, click the install icon at the right end of the address bar.
              </Step>
              <Step n={2}>
                Click <strong>Install</strong>. {brand.name} opens in its own window.
              </Step>
            </>
          )}
        </ol>
      )}
      <p className="text-[13px] text-[var(--text-secondary)]">
        Installing is free and needs no app store. You can keep using {brand.name} in the browser too.
      </p>
    </div>
  );
}

/**
 * Dismissible prompt shown on the dashboard until the app is installed or
 * the user closes it (PRD Journey A step 6). Never shown twice once dismissed.
 */
export function InstallBanner() {
  const platform = usePlatform();
  const [hidden, setHidden] = React.useState(true);
  React.useEffect(() => setHidden(installGuideDismissed()), []);

  if (!platform || platform === "installed" || hidden) return null;

  return (
    <div className="no-print mb-4 flex items-start gap-3 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4">
      <Download className="mt-0.5 h-5 w-5 shrink-0 text-[var(--green)]" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text)]">Install {brand.name} on this device</p>
        <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
          Opens like an app from your home screen and keeps working offline. No app store needed.
        </p>
        <Link href="/install" className="mt-2 inline-block text-[13px] font-semibold text-[var(--green)]">
          Show me how
        </Link>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          dismissInstallGuide();
          setHidden(true);
        }}
        className="-m-1 rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--muted)]"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
