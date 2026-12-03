"use client";

import * as React from "react";
import Link from "next/link";
import {
  CircleHelp,
  CloudOff,
  Download,
  Mail,
  MessageCircle,
  RefreshCw,
} from "lucide-react";
import { brand } from "@/lib/brand";
import { PageHeader } from "@/components/shell/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Faq {
  q: string;
  a: React.ReactNode;
}

const FAQS: Faq[] = [
  {
    q: "How do I record my first sale?",
    a: (
      <>
        Tap <strong>Add Sale</strong> in the bottom bar. Search for a customer
        or add one on the spot, add one or more items with quantity and price,
        enter how much was paid, then save. The balance is calculated for you.
      </>
    ),
  },
  {
    q: "What does “saved on this device” mean?",
    a: (
      <>
        When you are offline, a sale is stored safely on this phone and marked{" "}
        <strong>Pending sync</strong>. It is not yet backed up to the server.
        When you are back online, Ledgerly uploads it automatically — you will
        see it change to backed up. Never delete the app while records are
        pending sync.
      </>
    ),
  },
  {
    q: "Why is my sale still pending?",
    a: (
      <>
        The upload has not reached the server yet. Check your connection and
        tap <strong>Sync now</strong> in the sync indicator. Retries are safe:
        the same record is never uploaded twice.
      </>
    ),
  },
  {
    q: "How do I record part-payment (balance)?",
    a: (
      <>
        Open the transaction from <strong>Records</strong>, tap{" "}
        <strong>Record payment</strong>, and enter each payment as it arrives.
        Every payment is kept in the history — nothing is overwritten.
      </>
    ),
  },
  {
    q: "Can I get my data out?",
    a: (
      <>
        Yes. Go to <strong>Settings → Data export</strong> to download CSV
        files of sales, payments, balances, customers, products and deliveries.
        Reports can also be exported from the Reports page.
      </>
    ),
  },
  {
    q: "Who can see my records?",
    a: (
      <>
        Only members of your business. Each business&apos;s data is isolated —
        no other business can access your customers, sales or payments.
      </>
    ),
  },
];

export default function HelpPage() {
  const [open, setOpen] = React.useState<number | null>(0);

  return (
    <div className="pb-6">
      <PageHeader
        title="Help & support"
        description="Quick answers about recording sales, payments and sync."
      />

      <div className="grid gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CircleHelp className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Frequently asked questions
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {FAQS.map((item, i) => (
              <div
                key={item.q}
                className="rounded-[var(--radius-control)] border border-[var(--border)]"
              >
                <button
                  type="button"
                  onClick={() => setOpen(open === i ? null : i)}
                  aria-expanded={open === i}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-sm font-semibold text-[var(--text)]"
                >
                  {item.q}
                  <span
                    aria-hidden
                    className={`text-[var(--text-secondary)] transition-transform ${
                      open === i ? "rotate-45" : ""
                    }`}
                  >
                    +
                  </span>
                </button>
                {open === i && (
                  <p className="border-t border-[var(--border)] px-4 py-3.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {item.a}
                  </p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[var(--green)]" aria-hidden />
              Contact support
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <a
              href={`mailto:${brand.supportEmail}`}
              className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3 font-medium text-[var(--text)] transition hover:border-[var(--green)]"
            >
              <Mail className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
              {brand.supportEmail}
            </a>
            {brand.supportWhatsapp && (
              <a
                href={`https://wa.me/${brand.supportWhatsapp}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border)] px-3.5 py-3 font-medium text-[var(--text)] transition hover:border-[var(--green)]"
              >
                <MessageCircle className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
                WhatsApp support
              </a>
            )}
            <div className="grid gap-2 pt-1 text-[var(--text-secondary)]">
              <span className="flex items-center gap-2">
                <CloudOff className="h-4 w-4" aria-hidden /> Offline recording
                keeps working without internet.
              </span>
              <span className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4" aria-hidden /> Pending records
                upload automatically when you reconnect.
              </span>
              <span className="flex items-center gap-2">
                <Download className="h-4 w-4" aria-hidden /> Export everything
                from Settings → Data export.
              </span>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-4 px-1 text-sm">
          <Link
            href={brand.privacyRoute}
            className="font-semibold text-[var(--green)] underline-offset-2 hover:underline"
          >
            Privacy policy
          </Link>
          <Link
            href={brand.termsRoute}
            className="font-semibold text-[var(--green)] underline-offset-2 hover:underline"
          >
            Terms of service
          </Link>
        </div>
      </div>
    </div>
  );
}
