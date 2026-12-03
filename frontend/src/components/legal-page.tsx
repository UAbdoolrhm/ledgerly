"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { brand } from "@/lib/brand";
import { Wordmark } from "@/components/logo";
import { CopyrightYear } from "@/components/copyright-year";

/**
 * Minimal chrome for standalone (non-app-shell) pages: help/legal content
 * linked from the landing page, onboarding and settings.
 */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  /** When the text was last reviewed, e.g. "December 2026". */
  updated: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <Link
            href="/"
            aria-label={`Back to ${brand.name} home`}
            className="flex items-center gap-2 text-[var(--text)]"
          >
            <Wordmark size={24} />
          </Link>
          <Link
            href="/"
            className="flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-8">
        <article className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[var(--shadow-card)]">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Last updated {updated}
          </p>
          <div className="prose-ledgerly mt-6 grid gap-4 text-[15px] leading-relaxed text-[var(--text)]">
            {children}
          </div>
        </article>
        <footer className="mt-6 pb-10 text-center text-[13px] text-[var(--text-secondary)]">
          <CopyrightYear />
        </footer>
      </main>
    </div>
  );
}
