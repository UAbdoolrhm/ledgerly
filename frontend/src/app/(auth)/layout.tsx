"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { brand } from "@/lib/brand";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Guest-only shell for auth screens: bounces already-signed-in users
 * to the app (dashboard or onboarding) once the session probe resolves.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    if (loading) return;
    if (user) {
      router.replace("/dashboard");
    } else {
      setReady(true);
    }
  }, [loading, user, router]);

  if (loading || !ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg)]">
        <Logo size={44} />
        <div className="w-56 space-y-2.5">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <span className="sr-only">Checking your session…</span>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg)]">
      <header className="px-6 pt-6 sm:px-8">
        <Link href="/" aria-label={`${brand.name} home`} className="inline-flex">
          <Logo size={34} />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-6 py-8 sm:px-8">
        <div className="w-full max-w-[420px]">{children}</div>
      </main>
      <footer className="pb-6 text-center text-[13px] text-[var(--text-secondary)]">
        {brand.name} — {brand.tagline}
      </footer>
    </div>
  );
}
