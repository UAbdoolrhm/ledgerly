"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  Search,
  SlidersHorizontal,
  Download,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
  ArrowUpDown,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { salesService } from "@/services/sales";
import { reportService } from "@/services/reports";
import { derivePaymentState } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { deliveryStatusLabel, paymentStatusLabel } from "@/lib/units";
import { downloadFile, toCsv } from "@/lib/filters";
import { makeScope } from "@/offline/types";
import { getLocalSales } from "@/offline/queue";
import { deviceReference, type LocalSale } from "@/offline/types";
import type { Sale } from "@/types/api";
import { PageHeader } from "@/components/shell/app-shell";
import { Money } from "@/components/money";
import { Badge, deliveryTone, paymentTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { formatPhone } from "@/lib/phone";

const PAGE_SIZE = 20;

export default function RecordsPage() {
  const { business, user } = useAuth();
  const { toast } = useToast();
  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [search, setSearch] = React.useState("");
  const [debouncedSearch, setDebouncedSearch] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [paymentStatus, setPaymentStatus] = React.useState("all");
  const [deliveryStatus, setDeliveryStatus] = React.useState("all");
  const [sort, setSort] = React.useState("sale_date");
  const [order, setOrder] = React.useState<"asc" | "desc">("desc");
  const [page, setPage] = React.useState(1);
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  React.useEffect(() => setPage(1), [debouncedSearch, from, to, paymentStatus, deliveryStatus, sort, order]);

  const query = useQuery({
    queryKey: [
      "sales",
      "list",
      { q: debouncedSearch, from, to, paymentStatus, deliveryStatus, sort, order, page },
    ],
    queryFn: () =>
      salesService.list({
        q: debouncedSearch || undefined,
        from: from || undefined,
        to: to || undefined,
        payment_status: paymentStatus === "all" ? undefined : paymentStatus,
        delivery_status: deliveryStatus === "all" ? undefined : deliveryStatus,
        sort,
        order,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
    placeholderData: (previous) => previous,
  });

  // Pending sales created on this device (PRD §8.5) — shown on page 1.
  const [localSales, setLocalSales] = React.useState<LocalSale[]>([]);
  const scope = makeScope(user?.id, business?.id);
  React.useEffect(() => {
    let cancelled = false;
    void getLocalSales()
      .list(scope)
      .then((rows) => {
        if (!cancelled) setLocalSales(rows.filter((row) => row.status !== "synced"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [scope, query.dataUpdatedAt]);

  const items = page === 1 ? [...localSales.map(toSaleRow), ...(query.data?.items ?? [])] : (query.data?.items ?? []);
  const total = (query.data?.total ?? 0) + (page === 1 ? localSales.length : 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const activeFilters =
    (debouncedSearch ? 1 : 0) +
    (from || to ? 1 : 0) +
    (paymentStatus !== "all" ? 1 : 0) +
    (deliveryStatus !== "all" ? 1 : 0);

  const resetFilters = () => {
    setSearch("");
    setFrom("");
    setTo("");
    setPaymentStatus("all");
    setDeliveryStatus("all");
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const csv = await reportService.exportCsv({
        report: "sales",
        format: "csv",
        q: debouncedSearch || undefined,
        from: from || undefined,
        to: to || undefined,
        payment_status: paymentStatus === "all" ? undefined : paymentStatus,
        delivery_status: deliveryStatus === "all" ? undefined : deliveryStatus,
      });
      downloadFile(`ledgerly-sales-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      toast({ title: "Export ready", description: "Your sales CSV has been downloaded.", tone: "success" });
    } catch (error) {
      // Fallback: build the CSV from the data already on screen.
      try {
        const headers = ["Transaction", "Date", "Customer", "Total", "Paid", "Balance", "Payment status", "Delivery status"];
        const rows = items.map((sale) => {
          const state = derivePaymentState(sale);
          return [
            sale.transaction_number,
            sale.sale_date,
            sale.customer?.full_name ?? sale.customer_name ?? "Walk-in",
            sale.total_amount,
            state.amountPaid ?? "",
            state.balance ?? "",
            paymentStatusLabel(state.status),
            deliveryStatusLabel(sale.delivery_status),
          ];
        });
        downloadFile(`ledgerly-sales-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(headers, rows));
        toast({
          title: "Export ready (from this screen)",
          description: error instanceof Error ? error.message : "Server export unavailable.",
          tone: "info",
        });
      } catch {
        toast({ title: "Export failed", description: "Please try again.", tone: "error" });
      }
    } finally {
      setExporting(false);
    }
  };

  const filterControls = (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-from">
            From
          </label>
          <Input id="filter-from" type="date" className="mt-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-to">
            To
          </label>
          <Input id="filter-to" type="date" className="mt-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-payment">
          Payment status
        </label>
        <Select
          id="filter-payment"
          className="mt-1.5"
          value={paymentStatus}
          onChange={(e) => setPaymentStatus(e.target.value)}
        >
          <option value="all">All</option>
          <option value="unpaid">Unpaid</option>
          <option value="partially_paid">Partially paid</option>
          <option value="paid">Paid</option>
        </Select>
      </div>
      <div>
        <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-delivery">
          Delivery status
        </label>
        <Select
          id="filter-delivery"
          className="mt-1.5"
          value={deliveryStatus}
          onChange={(e) => setDeliveryStatus(e.target.value)}
        >
          <option value="all">All</option>
          <option value="pending">Pending</option>
          <option value="preparing">Preparing</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
          <option value="not_required">Not required</option>
        </Select>
      </div>
      <div>
        <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-sort">
          Sort by
        </label>
        <Select
          id="filter-sort"
          className="mt-1.5"
          value={`${sort}:${order}`}
          onChange={(e) => {
            const [nextSort, nextOrder] = e.target.value.split(":");
            setSort(nextSort);
            setOrder(nextOrder as "asc" | "desc");
          }}
        >
          <option value="sale_date:desc">Date — newest first</option>
          <option value="sale_date:asc">Date — oldest first</option>
          <option value="total_amount:desc">Total — highest first</option>
          <option value="total_amount:asc">Total — lowest first</option>
        </Select>
      </div>
      <Button variant="outline" fullWidth onClick={resetFilters}>
        Clear filters
      </Button>
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Records"
        description="Every transaction in your business — searchable and exportable."
        actions={
          <Button
            variant="outline"
            size="sm"
            loading={exporting}
            onClick={() => void exportCsv()}
            icon={<Download className="h-4 w-4" aria-hidden />}
          >
            Export CSV
          </Button>
        }
      />

      <div className="mb-4 flex gap-2">
        <Input
          aria-label="Search records"
          placeholder="Search transaction, customer or phone…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leading={<Search className="h-4 w-4" aria-hidden />}
          className="flex-1"
        />
        <Button
          variant="outline"
          className="relative md:hidden"
          onClick={() => setFiltersOpen(true)}
          aria-label="Filters"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          {activeFilters > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--green)] px-1 text-[11px] font-bold text-white">
              {activeFilters}
            </span>
          )}
        </Button>
      </div>

      <div className="hidden md:mb-4 md:block md:rounded-[var(--radius-card)] md:border md:border-[var(--border)] md:bg-[var(--surface)] md:p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-from-desktop">
              From
            </label>
            <Input id="filter-from-desktop" type="date" className="mt-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="w-40">
            <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-to-desktop">
              To
            </label>
            <Input id="filter-to-desktop" type="date" className="mt-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="w-44">
            <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-payment-desktop">
              Payment
            </label>
            <Select id="filter-payment-desktop" className="mt-1.5" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="all">All</option>
              <option value="unpaid">Unpaid</option>
              <option value="partially_paid">Partially paid</option>
              <option value="paid">Paid</option>
            </Select>
          </div>
          <div className="w-44">
            <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-delivery-desktop">
              Delivery
            </label>
            <Select id="filter-delivery-desktop" className="mt-1.5" value={deliveryStatus} onChange={(e) => setDeliveryStatus(e.target.value)}>
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="preparing">Preparing</option>
              <option value="dispatched">Dispatched</option>
              <option value="delivered">Delivered</option>
              <option value="not_required">Not required</option>
            </Select>
          </div>
          <div className="w-52">
            <label className="block text-[13px] font-semibold text-[var(--text)]" htmlFor="filter-sort-desktop">
              <ArrowUpDown className="mr-1 inline h-3.5 w-3.5" aria-hidden />
              Sort
            </label>
            <Select
              id="filter-sort-desktop"
              className="mt-1.5"
              value={`${sort}:${order}`}
              onChange={(e) => {
                const [nextSort, nextOrder] = e.target.value.split(":");
                setSort(nextSort);
                setOrder(nextOrder as "asc" | "desc");
              }}
            >
              <option value="sale_date:desc">Date — newest first</option>
              <option value="sale_date:asc">Date — oldest first</option>
              <option value="total_amount:desc">Total — highest first</option>
              <option value="total_amount:asc">Total — lowest first</option>
            </Select>
          </div>
          {activeFilters > 0 && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear
            </Button>
          )}
        </div>
      </div>

      <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter records">
        {filterControls}
      </Sheet>

      {query.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <ErrorState
            message="Records couldn't be loaded. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={<ReceiptText className="h-5 w-5" aria-hidden />}
            title={activeFilters > 0 ? "No matching records" : "No transactions yet"}
            description={
              activeFilters > 0
                ? "Try changing your search or filters."
                : "Record your first sale and it will appear here."
            }
            action={
              activeFilters > 0 ? (
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : (
                <Link
                  href="/sales/new"
                  className="inline-flex h-11 items-center rounded-[var(--radius-control)] bg-[var(--green)] px-4 text-sm font-semibold text-white"
                >
                  New sale
                </Link>
              )
            }
          />
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Transaction</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Delivery</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((sale) => (
                  <RecordRow key={sale.id} sale={sale} currency={currency} timezone={timezone} />
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-2.5 md:hidden">
            {items.map((sale) => {
              const state = derivePaymentState(sale);
              return (
                <li key={sale.id}>
                  <Link
                    href={`/records/${sale.id}`}
                    className="block rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--text)]">
                          {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in customer"}
                        </p>
                        <p className="truncate text-[13px] text-[var(--text-secondary)]">
                          {sale.transaction_number} · {formatDate(sale.sale_date, timezone)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <Money value={sale.total_amount} currency={sale.currency_code ?? currency} className="block text-sm" />
                        <Badge tone={paymentTone(state.status)} className="mt-1">
                          {paymentStatusLabel(state.status)}
                        </Badge>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[13px]">
                      <span className="text-[var(--text-secondary)]">
                        Balance{" "}
                        <span className="amount font-semibold text-[var(--text)]">
                          <Money value={state.balance} currency={sale.currency_code ?? currency} />
                        </span>
                      </span>
                      <Badge tone={deliveryTone(sale.delivery_status)}>
                        {deliveryStatusLabel(sale.delivery_status)}
                      </Badge>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Pagination">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Page {page} of {totalPages} · {total} record{total === 1 ? "" : "s"}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  icon={<ChevronLeft className="h-4 w-4" aria-hidden />}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function RecordRow({
  sale,
  currency,
  timezone,
}: {
  sale: Sale;
  currency: string;
  timezone?: string;
}) {
  const state = derivePaymentState(sale);
  return (
    <TableRow>
      <TableCell>
        <Link href={`/records/${sale.id}`} className="block">
          <span className="block font-mono text-[13px] font-semibold text-[var(--text)]">
            {sale.transaction_number}
          </span>
          <span className="block text-[13px] text-[var(--text-secondary)]">
            {formatDate(sale.sale_date, timezone)}
          </span>
        </Link>
      </TableCell>
      <TableCell>
        <span className="block font-medium text-[var(--text)]">
          {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in"}
        </span>
        {sale.customer_phone && (
          <span className="block text-[13px] text-[var(--text-secondary)]">{formatPhone(sale.customer_phone)}</span>
        )}
      </TableCell>
      <TableCell className="text-right">
        <Money value={sale.total_amount} currency={sale.currency_code ?? currency} />
      </TableCell>
      <TableCell className="text-right">
        <Money value={state.amountPaid} currency={sale.currency_code ?? currency} />
      </TableCell>
      <TableCell className="text-right">
        <Money
          value={state.balance}
          currency={sale.currency_code ?? currency}
          className={state.balance && Number(state.balance) > 0 ? "text-[var(--warning)]" : ""}
        />
      </TableCell>
      <TableCell>
        <Badge tone={paymentTone(state.status)} dot>
          {paymentStatusLabel(state.status)}
        </Badge>
      </TableCell>
      <TableCell>
        <Badge tone={deliveryTone(sale.delivery_status)}>
          {deliveryStatusLabel(sale.delivery_status)}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

/** Convert a pending local sale into a display row (marked, never faked). */
function toSaleRow(local: LocalSale): Sale {
  return {
    id: local.local_id,
    transaction_number: deviceReference(local.local_id),
    sale_date: local.sale_date,
    customer_id: null,
    customer_name: local.customer_name,
    currency_code: local.currency_code,
    subtotal: local.total_amount,
    discount_amount: "0",
    total_amount: local.total_amount,
    amount_paid: local.amount_paid,
    balance: local.balance,
    payment_status: local.balance === "0.00" ? "paid" : "unpaid",
    status: "draft",
    notes: null,
  };
}
