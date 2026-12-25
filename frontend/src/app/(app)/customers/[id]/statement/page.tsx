"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer, Share2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { customerService } from "@/services/customers";
import { formatMoney } from "@/lib/money";
import { businessToday, formatDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { PageHeader } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";

/**
 * Customer statement (PRD §10.3): every purchase and payment in a date
 * range, with the balance carried in and a running balance. Printable;
 * on phones, Print → Save as PDF produces a file to share.
 */
export default function CustomerStatementPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { business } = useAuth();
  const timezone = business?.timezone;
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState(() => businessToday(timezone));
  const invalidRange = Boolean(from && to && from > to);

  const query = useQuery({
    queryKey: ["customer-statement", id, from, to],
    queryFn: () => customerService.statement(id, { from: from || undefined, to: to || undefined }),
    enabled: Boolean(id) && !invalidRange,
    retry: false,
  });

  const statement = query.data;
  const currency = statement?.business.currency_code ?? business?.currency_code ?? "NGN";
  const fmt = (value: string) => formatMoney(value, currency);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const shareSummary = async () => {
    if (!statement) return;
    const lines = [
      `${statement.business.name} — statement for ${statement.customer.full_name}`,
      `${statement.date_from ? formatDate(statement.date_from, timezone) : "Start"} to ${formatDate(statement.date_to, timezone)}`,
      `Opening balance: ${fmt(statement.opening_balance)}`,
      ...statement.entries.map(
        (e) =>
          `${formatDate(e.date, timezone)}  ${e.description} ${e.reference}  ${
            e.type === "sale" ? fmt(e.charge) : `-${fmt(e.credit)}`
          }`,
      ),
      `Balance due: ${fmt(statement.closing_balance)}`,
    ];
    try {
      await navigator.share({ text: lines.join("\n") });
    } catch {
      /* cancelled */
    }
  };

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => router.back()} className="no-print mb-2 -ml-2">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back
      </Button>

      <div className="no-print">
        <PageHeader
          title="Customer statement"
          description="Purchases and payments in the selected period, with the balance carried in."
          actions={
            <div className="flex gap-2">
              {canShare && (
                <Button variant="outline" size="sm" onClick={shareSummary} disabled={!statement} icon={<Share2 className="h-4 w-4" aria-hidden />}>
                  Share
                </Button>
              )}
              <Button size="sm" onClick={() => window.print()} disabled={!statement} icon={<Printer className="h-4 w-4" aria-hidden />}>
                Print / Save PDF
              </Button>
            </div>
          }
        />

        <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
          <div>
            <Label htmlFor="statement-from">From</Label>
            <Input id="statement-from" type="date" className="mt-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="statement-to">To</Label>
            <Input id="statement-to" type="date" className="mt-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          {invalidRange && (
            <p role="alert" className="col-span-2 text-[13px] text-[var(--error)]">
              &ldquo;From&rdquo; must be on or before &ldquo;To&rdquo;.
            </p>
          )}
        </div>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
      ) : query.isError || !statement ? (
        invalidRange ? null : (
          <Card>
            <ErrorState message="The statement couldn't be loaded." onRetry={() => void query.refetch()} />
          </Card>
        )
      ) : (
        <Card className="print-card">
          <CardContent>
            <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row">
              <div>
                <p className="text-base font-semibold text-[var(--text)]">{statement.business.name}</p>
                {[statement.business.address, formatPhone(statement.business.phone_number), statement.business.email]
                  .filter(Boolean)
                  .map((line) => (
                    <p key={line} className="text-[13px] text-[var(--text-secondary)]">
                      {line}
                    </p>
                  ))}
              </div>
              <div className="sm:text-right">
                <p className="text-sm font-semibold text-[var(--text)]">{statement.customer.full_name}</p>
                {statement.customer.phone_number && (
                  <p className="text-[13px] text-[var(--text-secondary)]">{formatPhone(statement.customer.phone_number)}</p>
                )}
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {statement.date_from ? formatDate(statement.date_from, timezone) : "All time"} –{" "}
                  {formatDate(statement.date_to, timezone)}
                </p>
              </div>
            </div>

            {statement.entries.length === 0 && Number(statement.opening_balance) === 0 ? (
              <EmptyState title="Nothing in this period" description="No purchases or payments between these dates." />
            ) : (
              <div className="overflow-x-auto">
                <table className="mt-3 w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-left text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">
                      <th className="py-2 font-medium">Date</th>
                      <th className="py-2 font-medium">Details</th>
                      <th className="py-2 text-right font-medium">Charge</th>
                      <th className="py-2 text-right font-medium">Paid</th>
                      <th className="py-2 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="amount divide-y divide-[var(--border)]">
                    <tr>
                      <td className="py-2 text-[var(--text-secondary)]">
                        {statement.date_from ? formatDate(statement.date_from, timezone) : "—"}
                      </td>
                      <td className="py-2 text-[var(--text-secondary)]">Opening balance</td>
                      <td />
                      <td />
                      <td className="py-2 text-right">{fmt(statement.opening_balance)}</td>
                    </tr>
                    {statement.entries.map((entry, index) => (
                      <tr key={`${entry.sale_id}-${entry.type}-${index}`}>
                        <td className="py-2 whitespace-nowrap">{formatDate(entry.date, timezone)}</td>
                        <td className="py-2">
                          {entry.description}{" "}
                          <span className="font-mono text-[12px] text-[var(--text-secondary)]">{entry.reference}</span>
                        </td>
                        <td className="py-2 text-right">{entry.type === "sale" ? fmt(entry.charge) : ""}</td>
                        <td className="py-2 text-right text-[var(--success)]">
                          {entry.type === "payment" ? fmt(entry.credit) : ""}
                        </td>
                        <td className="py-2 text-right">{fmt(entry.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <dl className="amount mt-4 grid grid-cols-2 gap-y-1 border-t border-[var(--border)] pt-4 text-sm sm:ml-auto sm:max-w-xs">
              <dt className="text-[var(--text-secondary)]">Purchases</dt>
              <dd className="text-right">{fmt(statement.total_charges)}</dd>
              <dt className="text-[var(--text-secondary)]">Payments</dt>
              <dd className="text-right">{fmt(statement.total_credits)}</dd>
              <dt className="font-semibold text-[var(--text)]">Balance due</dt>
              <dd className="text-right font-semibold text-[var(--text)]">{fmt(statement.closing_balance)}</dd>
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
