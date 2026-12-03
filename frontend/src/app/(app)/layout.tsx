"use client";

import * as React from "react";
import { Suspense } from "react";
import { AppShell, ShellSkeleton } from "@/components/shell/app-shell";

/**
 * Authenticated area — wraps every protected screen in the app shell.
 * The Suspense boundary lets Next stream the pathname-dependent shell
 * during prerendering of dynamic routes.
 */
export default function AppAreaLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
