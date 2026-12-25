"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Wallet, Users, ReceiptText, Phone, MessageCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { salesService, paymentService } from "@/services/sales";
import { customerService } from "@/services/customers";
import { derivePaymentState, toDecimal } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { paymentMethodLabel, paymentStatusLabel } from "@/lib/units";
import { telLink, whatsappLink } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { Money } from "@/components/money";
import { RecordPaymentDialog } from "@/components/records/record-payment-dialog";
import { Badge, paymentTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import type { Sale } from "@/types/api";
import { formatPhone } from "@/lib/phone";

/** Tolerant shape for GET /payments rows (PRD §7.8). */
interface PaymentRow {
  id: string;
  sale_id?: string;
  transaction_number?: string | null;
  customer_name?: string | null;
  amount: string;
  currency_code?: string | null;
  payment_method: string;
  payment_reference?: string | null;
  payment_date?: string | null;
  created_at?: string | null;
  recorded_by_name?: string | null;
}

const HISTORY_PAGE = 25;

export default function PaymentsPage() {
  const { business } = useAuth();
  const queryClient = useQueryClient();
  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [historyPage, setHistoryPage] = React.useState(1);
  const [paying, setPaying] = React.useState<Sale | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  React.useEffect(() => setHistoryPage(1), [from, to, debounced]);

  // ---- Outstanding (sale-level balances) ----
  const outstandingQuery = useQuery({
    queryKey: ["sales", "outstanding", { from, to, q: debounced }],
    queryFn: async () => {
      const page = await salesService.list({
        from: from || undefined,
        to: to || undefined,
        q: debounced || undefined,
        limit: 200,
        sort: "sale_date",
        order: "desc",
      });
      return page.items.filter((sale) => {
        const state = derivePaymentState(sale);
        return state.balance !== null && toDecimal(state.balance).greaterThan(0) && sale.status !== "voided";
      });
    },
  });

  // ---- Customer-level balances ----
  const customersQuery = useQuery({
    queryKey: ["customers", "balances"],
    queryFn: async () => {
      const page = await customerService.list({ limit: 200 });
      return page.items.filter(
        (customer) => customer.outstanding_balance != null && toDecimal(customer.outstanding_balance).greaterThan(0),
      );
    },
  });

  // ---- Payment history ----
  const historyQuery = useQuery({
    queryKey: ["payments", "history", { from, to, q: debounced, historyPage }],
    queryFn: () =>
      paymentService.list({
        from: from || undefined,
        to: to || undefined,
        q: debounced || undefined,
        limit: HISTORY_PAGE,
        offset: (historyPage - 1) * HISTORY_PAGE,
      }),
    placeholderData: (previous) => previous,
  });

  const historyItems = (historyQuery.data?.items ?? []) as unknown as PaymentRow[];
  const historyTotal = historyQuery.data?.total ?? 0;
  const historyTotalPages = Math.max(1, Math.ceil(historyTotal / HISTORY_PAGE));

  const outstanding = outstandingQuery.data ?? [];
  const outstandingTotal = outstanding.reduce(
    (sum, sale) => sum.plus(toDecimal(derivePaymentState(sale).balance ?? "0")),
    toDecimal(0),
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sales"] });
    void queryClient.invalidateQueries({ queryKey: ["payments"] });
    void queryClient.invalidateQueries({ queryKey: ["customers"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const filterRow = (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row">
      <Input
        aria-label="Search payments"
        placeholder="Search customer or transaction…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        leading={<Search className="h-4 w-4" aria-hidden />}
        className="sm:flex-1"
      />
      <Input
        aria-label="From date"
        type="date"
        value={from}
        onChange={(e) => setFrom(e.target.value)}
        className="sm:w-44"
      />
      <Input
        aria-label="To date"
        type="date"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        className="sm:w-44"
      />
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Payments & outstanding"
        description="Who owes you, what they paid and when — the money you're waiting on."
      />

      {filterRow}

      <Tabs defaultValue="outstanding">
        <TabsList>
          <TabsTrigger value="outstanding">
            Outstanding{outstanding.length ? ` (${outstanding.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="customers">By customer</TabsTrigger>
          <TabsTrigger value="history">Payment history</TabsTrigger>
        </TabsList>

        {/* ---------------- Outstanding ---------------- */}
        <TabsContent value="outstanding">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {outstanding.length} sale{outstanding.length === 1 ? "" : "s"} with a balance
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Total owed:{" "}
              <span className="amount font-semibold text-[var(--warning)]">
                {outstandingQuery.isLoading ? "…" : outstandingTotal.toFixed(2)}{" "}
                <span className="text-[var(--text-secondary)]">{currency}</span>
              </span>
            </p>
          </div>

          {outstandingQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full rounded-[var(--radius-card)]" />
              ))}
            </div>
          ) : outstandingQuery.isError ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <ErrorState
                message="Outstanding balances couldn't be loaded."
                onRetry={() => void outstandingQuery.refetch()}
              />
            </div>
          ) : outstanding.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <EmptyState
                icon={<Wallet className="h-5 w-5" aria-hidden />}
                title="Nothing outstanding"
                description="Every recorded sale has been fully paid. Nice."
              />
            </div>
          ) : (
            <ul className="space-y-3">
              {outstanding.map((sale) => {
                const state = derivePaymentState(sale);
                return (
                  <li
                    key={sale.id}
                    className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/records/${sale.id}`}
                          className="block text-sm font-semibold text-[var(--text)] hover:underline"
                        >
                          {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in customer"}
                        </Link>
                        <p className="text-[13px] text-[var(--text-secondary)]">
                          {sale.transaction_number} · {formatDate(sale.sale_date, timezone)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Badge tone={paymentTone(state.status)} dot>
                            {paymentStatusLabel(state.status)}
                          </Badge>
                          <span className="text-[13px] text-[var(--text-secondary)]">
                            Paid <span className="amount">{state.amountPaid ?? "0"}</span> of{" "}
                            <span className="amount">{sale.total_amount}</span>
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <div className="text-right">
                          <p className="text-[13px] text-[var(--text-secondary)]">Balance</p>
                          <Money
                            value={state.balance}
                            currency={sale.currency_code ?? currency}
                            className="text-lg"
                            valueClassName="text-[var(--warning)]"
                          />
                        </div>
                        <Button size="sm" onClick={() => setPaying(sale)} icon={<Wallet className="h-4 w-4" aria-hidden />}>
                          Record payment
                        </Button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>

        {/* ---------------- By customer ---------------- */}
        <TabsContent value="customers">
          {customersQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-[var(--radius-card)]" />
              ))}
            </div>
          ) : customersQuery.isError ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <ErrorState
                message="Customer balances couldn't be loaded."
                onRetry={() => void customersQuery.refetch()}
              />
            </div>
          ) : (customersQuery.data ?? []).length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <EmptyState
                icon={<Users className="h-5 w-5" aria-hidden />}
                title="No customer balances"
                description="Nobody owes you money right now."
              />
            </div>
          ) : (
            <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <table className="w-full text-sm">
                <thead className="bg-[var(--muted)] text-left text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Purchases</th>
                    <th className="px-4 py-3 text-right">Outstanding</th>
                    <th className="px-4 py-3 text-right">Contact</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(customersQuery.data ?? []).map((customer) => (
                    <tr key={customer.id}>
                      <td className="px-4 py-3">
                        <Link
                          href={`/customers/${customer.id}`}
                          className="font-medium text-[var(--text)] hover:underline"
                        >
                          {customer.full_name}
                        </Link>
                        <span className="block text-[13px] text-[var(--text-secondary)]">
                          {customer.phone_number ? formatPhone(customer.phone_number) : "No phone number"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Money value={customer.total_purchases ?? null} currency={currency} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Money
                          value={customer.outstanding_balance ?? null}
                          currency={currency}
                          className="font-semibold"
                          valueClassName="text-[var(--warning)]"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          {customer.phone_number && (
                            <>
                              <a
                                href={telLink(customer.phone_number)}
                                aria-label={`Call ${customer.full_name}`}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--muted)]"
                              >
                                <Phone className="h-4 w-4" aria-hidden />
                              </a>
                              <a
                                href={whatsappLink(customer.phone_number)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp ${customer.full_name}`}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--muted)]"
                              >
                                <MessageCircle className="h-4 w-4" aria-hidden />
                              </a>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* ---------------- History ---------------- */}
        <TabsContent value="history">
          {historyQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-[var(--radius-card)]" />
              ))}
            </div>
          ) : historyQuery.isError ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <ErrorState
                message="Payment history couldn't be loaded."
                onRetry={() => void historyQuery.refetch()}
              />
            </div>
          ) : historyItems.length === 0 ? (
            <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
              <EmptyState
                icon={<ReceiptText className="h-5 w-5" aria-hidden />}
                title="No payments recorded yet"
                description="Payments you record against sales will appear here."
              />
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
                <table className="w-full text-sm">
                  <thead className="bg-[var(--muted)] text-left text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Customer / transaction</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {historyItems.map((payment) => (
                      <tr key={payment.id}>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {formatDateTime(payment.payment_date ?? payment.created_at, timezone)}
                        </td>
                        <td className="px-4 py-3">
                          {payment.sale_id ? (
                            <Link href={`/records/${payment.sale_id}`} className="font-medium text-[var(--text)] hover:underline">
                              {payment.transaction_number ?? payment.customer_name ?? "Sale"}
                            </Link>
                          ) : (
                            <span className="font-medium text-[var(--text)]">
                              {payment.transaction_number ?? payment.customer_name ?? "—"}
                            </span>
                          )}
                          {payment.payment_reference && (
                            <span className="block text-[13px] text-[var(--text-secondary)]">
                              Ref: {payment.payment_reference}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          {paymentMethodLabel(payment.payment_method)}
                          {payment.recorded_by_name && (
                            <span className="block text-[12px] text-[var(--text-muted)]">
                              by {payment.recorded_by_name}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Money
                            value={payment.amount}
                            currency={payment.currency_code ?? currency}
                            className="font-semibold"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {historyTotalPages > 1 && (
                <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Pagination">
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Page {historyPage} of {historyTotalPages} · {historyTotal} payment
                    {historyTotal === 1 ? "" : "s"}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={historyPage <= 1}
                      onClick={() => setHistoryPage((p) => p - 1)}
                      icon={<ChevronLeft className="h-4 w-4" aria-hidden />}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={historyPage >= historyTotalPages}
                      onClick={() => setHistoryPage((p) => p + 1)}
                    >
                      Next <ChevronRight className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                </nav>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>

      {paying && (
        <RecordPaymentDialog
          open
          onClose={() => setPaying(null)}
          saleId={paying.id}
          balance={derivePaymentState(paying).balance ?? "0"}
          currency={paying.currency_code ?? currency}
          onRecorded={invalidate}
        />
      )}
    </div>
  );
}
