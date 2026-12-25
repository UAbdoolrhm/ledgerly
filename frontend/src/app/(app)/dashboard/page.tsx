"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Plus,
  ArrowRight,
  TrendingUp,
  Wallet,
  Users,
  Truck,
  PackageSearch,
  ReceiptText,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { reportService } from "@/services/reports";
import { normalizeOverview } from "@/services/overview";
import { salesService } from "@/services/sales";
import { customerService } from "@/services/customers";
import { deliveryService } from "@/services/deliveries";
import { businessToday, formatDate } from "@/lib/dates";
import { derivePaymentState, formatMoney } from "@/lib/money";
import { paymentStatusLabel } from "@/lib/units";
import { PageHeader } from "@/components/shell/app-shell";
import { SalesTrendChart } from "@/components/dashboard/sales-trend-chart";
import { Money } from "@/components/money";
import { Badge, deliveryTone, paymentTone } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatPhone } from "@/lib/phone";
import { InstallBanner } from "@/components/install/install-guide";

export default function DashboardPage() {
  const { business } = useAuth();
  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;
  const [range, setRange] = React.useState<"7d" | "30d">("7d");

  const overviewQuery = useQuery({
    queryKey: ["overview", range],
    queryFn: async () => normalizeOverview(await reportService.overview({ range })),
  });

  const recentSalesQuery = useQuery({
    queryKey: ["sales", "recent"],
    queryFn: () => salesService.list({ limit: 5, sort: "sale_date", order: "desc" }),
  });

  const recentCustomersQuery = useQuery({
    queryKey: ["customers", "recent"],
    queryFn: () => customerService.list({ limit: 5 }),
  });

  const pendingPaymentsQuery = useQuery({
    queryKey: ["sales", "pending-payments"],
    queryFn: () => salesService.list({ limit: 5, payment_status: "partially_paid" }),
  });

  const pendingDeliveriesQuery = useQuery({
    queryKey: ["deliveries", "pending"],
    queryFn: () => deliveryService.list({ limit: 5, status: "pending" }),
  });

  const overview = overviewQuery.data;
  const overviewError = overviewQuery.isError;

  const greeting = React.useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }, []);

  return (
    <div>
      <PageHeader
        title={`${greeting}${business ? `, ${business.name.split(" ")[0]}` : ""}`}
        description={formatDate(businessToday(timezone), timezone)}
        actions={
          <>
            <Link
              href="/sales/new"
              className="inline-flex h-11 items-center gap-2 rounded-[var(--radius-control)] bg-[var(--green)] px-4 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(16,28,44,0.08)] transition hover:brightness-108 active:scale-[0.985]"
            >
              <Plus className="h-4 w-4" aria-hidden strokeWidth={2.5} />
              New sale
            </Link>
          </>
        }
      />

      <InstallBanner />

      {/* ---- Summary cards (PRD §4.6 Screen 3) ---- */}
      <section aria-label="Today's summary">
        {overviewError ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
            <ErrorState
              message="We couldn't load today's figures. Nothing has been guessed — try again."
              onRetry={() => void overviewQuery.refetch()}
              className="py-8"
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              label="Sales today"
              hint="Gross value of sales recorded today"
              icon={<TrendingUp className="h-4 w-4" aria-hidden />}
              loading={overviewQuery.isLoading}
              value={overview ? formatMoney(overview.sales_today, currency) : null}
              tone="primary"
            />
            <SummaryCard
              label="Payments received today"
              hint="Cash actually received today"
              icon={<Wallet className="h-4 w-4" aria-hidden />}
              loading={overviewQuery.isLoading}
              value={overview ? formatMoney(overview.payments_today, currency) : null}
              tone="success"
            />
            <SummaryCard
              label="Outstanding balances"
              hint="What customers still owe"
              icon={<Users className="h-4 w-4" aria-hidden />}
              loading={overviewQuery.isLoading}
              value={overview ? formatMoney(overview.outstanding_total, currency) : null}
              tone="warning"
              href="/payments"
            />
            <SummaryCard
              label="Pending deliveries"
              hint="Orders not yet delivered"
              icon={<Truck className="h-4 w-4" aria-hidden />}
              loading={overviewQuery.isLoading}
              value={overview ? String(overview.pending_deliveries) : null}
              suffix={overview && overview.pending_deliveries === 1 ? "order" : "orders"}
              tone="info"
              href="/deliveries"
            />
          </div>
        )}
      </section>

      {/* ---- Sales trend ---- */}
      <section aria-label="Sales trend" className="mt-4">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Sales trend</CardTitle>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                  Gross sales value by day — not cash received.
                </p>
              </div>
              <Tabs value={range} onValueChange={(v) => setRange(v as "7d" | "30d")}>
                <TabsList>
                  <TabsTrigger value="7d">7 days</TabsTrigger>
                  <TabsTrigger value="30d">30 days</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardHeader>
          <CardContent>
            {overviewQuery.isLoading ? (
              <Skeleton className="h-56 w-full sm:h-64" />
            ) : overviewError ? (
              <ErrorState
                message="The trend chart couldn't be loaded."
                onRetry={() => void overviewQuery.refetch()}
                className="py-8"
              />
            ) : overview && overview.trend.length > 0 ? (
              <SalesTrendChart
                data={overview.trend}
                currency={currency}
                ariaLabel={`Sales trend for the last ${range === "7d" ? "7" : "30"} days`}
              />
            ) : (
              <EmptyState
                icon={<TrendingUp className="h-5 w-5" aria-hidden />}
                title="No sales yet"
                description="Record your first sale and your trend will appear here."
                action={
                  <Link
                    href="/sales/new"
                    className="inline-flex h-11 items-center rounded-[var(--radius-control)] bg-[var(--green)] px-4 text-sm font-semibold text-white"
                  >
                    Record a sale
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>
      </section>

      {/* ---- Recent transactions + recent customers ---- */}
      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent transactions</CardTitle>
            <Link
              href="/records"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--green)] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {recentSalesQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : recentSalesQuery.isError ? (
              <ErrorState
                message="Recent transactions couldn't be loaded."
                onRetry={() => void recentSalesQuery.refetch()}
                className="py-6"
              />
            ) : (recentSalesQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={<ReceiptText className="h-5 w-5" aria-hidden />}
                title="No transactions yet"
                description="Your latest sales will show up here."
                className="py-8"
              />
            ) : (
              <ul className="-mx-2 divide-y divide-[var(--border)]">
                {recentSalesQuery.data!.items.map((sale) => {
                  const state = derivePaymentState(sale);
                  return (
                    <li key={sale.id}>
                      <Link
                        href={`/records/${sale.id}`}
                        className="flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-3 hover:bg-[var(--muted)]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--text)]">
                            {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in customer"}
                          </span>
                          <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                            {sale.transaction_number} · {formatDate(sale.sale_date, timezone)}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <Money value={sale.total_amount} currency={sale.currency_code ?? currency} className="block text-sm" />
                          <Badge tone={paymentTone(state.status)} className="mt-1">
                            {paymentStatusLabel(state.status)}
                          </Badge>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent customers</CardTitle>
            <Link
              href="/customers"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--green)] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {recentCustomersQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : recentCustomersQuery.isError ? (
              <ErrorState
                message="Recent customers couldn't be loaded."
                onRetry={() => void recentCustomersQuery.refetch()}
                className="py-6"
              />
            ) : (recentCustomersQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" aria-hidden />}
                title="No customers yet"
                description="Add a customer while recording a sale, or from the Customers tab."
                className="py-8"
              />
            ) : (
              <ul className="-mx-2 divide-y divide-[var(--border)]">
                {recentCustomersQuery.data!.items.map((customer) => (
                  <li key={customer.id}>
                    <Link
                      href={`/customers/${customer.id}`}
                      className="flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-3 hover:bg-[var(--muted)]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[13px] font-bold text-[var(--green)]">
                        {customer.full_name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text)]">
                          {customer.full_name}
                        </span>
                        <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                          {customer.phone_number ? formatPhone(customer.phone_number) : "No phone number"}
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {/* ---- Pending payments + pending deliveries ---- */}
      <section className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pending payments</CardTitle>
            <Link
              href="/payments"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--green)] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {pendingPaymentsQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : pendingPaymentsQuery.isError ? (
              <ErrorState
                message="Pending payments couldn't be loaded."
                onRetry={() => void pendingPaymentsQuery.refetch()}
                className="py-6"
              />
            ) : (pendingPaymentsQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Wallet className="h-5 w-5" aria-hidden />}
                title="Nothing outstanding"
                description="Sales with a balance due will appear here."
                className="py-8"
              />
            ) : (
              <ul className="-mx-2 divide-y divide-[var(--border)]">
                {pendingPaymentsQuery.data!.items.map((sale) => {
                  const state = derivePaymentState(sale);
                  return (
                    <li key={sale.id}>
                      <Link
                        href={`/records/${sale.id}`}
                        className="flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-3 hover:bg-[var(--muted)]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--text)]">
                            {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in customer"}
                          </span>
                          <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                            {sale.transaction_number}
                          </span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-[13px] text-[var(--text-secondary)]">Balance</span>
                          <Money
                            value={state.balance}
                            currency={sale.currency_code ?? currency}
                            className="block text-sm text-[var(--warning)]"
                          />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending deliveries</CardTitle>
            <Link
              href="/deliveries"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--green)] hover:underline"
            >
              View all <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent>
            {pendingDeliveriesQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : pendingDeliveriesQuery.isError ? (
              <ErrorState
                message="Pending deliveries couldn't be loaded."
                onRetry={() => void pendingDeliveriesQuery.refetch()}
                className="py-6"
              />
            ) : (pendingDeliveriesQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={<PackageSearch className="h-5 w-5" aria-hidden />}
                title="No pending deliveries"
                description="Orders awaiting delivery will appear here."
                className="py-8"
              />
            ) : (
              <ul className="-mx-2 divide-y divide-[var(--border)]">
                {pendingDeliveriesQuery.data!.items.map((delivery) => (
                  <li key={delivery.id}>
                    <Link
                      href={`/records/${delivery.sale_id}`}
                      className="flex items-center gap-3 rounded-[var(--radius-control)] px-2 py-3 hover:bg-[var(--muted)]"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text)]">
                          {delivery.recipient_name ?? "Delivery"}
                        </span>
                        <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                          {delivery.address_snapshot}
                        </span>
                      </span>
                      <Badge tone={deliveryTone(delivery.status)}>
                        {delivery.status.replace(/^\w/, (c) => c.toUpperCase())}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function SummaryCard({
  label,
  hint,
  icon,
  value,
  suffix,
  loading,
  tone,
  href,
}: {
  label: string;
  hint: string;
  icon: React.ReactNode;
  value: string | null;
  suffix?: string;
  loading: boolean;
  tone: "primary" | "success" | "warning" | "info";
  href?: string;
}) {
  const toneClass = {
    primary: "bg-[var(--primary-soft)] text-[var(--green)]",
    success: "bg-[var(--success-soft)] text-[var(--success)]",
    warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
    info: "bg-[var(--info-soft)] text-[var(--info)]",
  }[tone];

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium leading-tight text-[var(--text-secondary)]">{label}</p>
        <span className={cnTone(toneClass)}>{icon}</span>
      </div>
      {loading ? (
        <Skeleton className="mt-3 h-7 w-24" />
      ) : value === null ? (
        <p className="mt-3 text-lg font-semibold text-[var(--text-muted)]">—</p>
      ) : (
        <p className="amount mt-3 text-[22px] leading-tight text-[var(--text)]">
          {value}
          {suffix && <span className="ml-1.5 text-[13px] font-medium text-[var(--text-secondary)]">{suffix}</span>}
        </p>
      )}
      <p className="mt-1.5 text-[12px] leading-snug text-[var(--text-muted)]">{hint}</p>
    </>
  );

  if (href && !loading && value !== null) {
    return (
      <Link
        href={href}
        className="block rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)] transition hover:border-[var(--border-strong)]"
      >
        {body}
      </Link>
    );
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
      {body}
    </div>
  );
}

function cnTone(value: string): string {
  return `flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] ${value}`;
}
