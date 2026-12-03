"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Truck, Phone, MessageCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { deliveryService } from "@/services/deliveries";
import { formatDate, formatDateTime } from "@/lib/dates";
import { DELIVERY_STATUSES, deliveryStatusLabel } from "@/lib/units";
import { telLink, whatsappLink } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { DeliveryStatusDialog } from "@/components/records/delivery-status-dialog";
import { Badge, deliveryTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import type { Delivery, Sale } from "@/types/api";

const PAGE_SIZE = 25;

export default function DeliveriesPage() {
  const { business } = useAuth();
  const queryClient = useQueryClient();
  const timezone = business?.timezone;

  const [status, setStatus] = React.useState("all");
  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [updating, setUpdating] = React.useState<(Delivery & { sale?: Sale }) | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  React.useEffect(() => setPage(1), [status, debounced, from, to]);

  const query = useQuery({
    queryKey: ["deliveries", "list", { status, q: debounced, from, to, page }],
    queryFn: () =>
      deliveryService.list({
        status: status === "all" ? undefined : status,
        q: debounced || undefined,
        from: from || undefined,
        to: to || undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }),
    placeholderData: (previous) => previous,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeFilter = status !== "all" || debounced || from || to;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["deliveries"] });
    void queryClient.invalidateQueries({ queryKey: ["sales"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const resetFilters = () => {
    setStatus("all");
    setSearch("");
    setFrom("");
    setTo("");
  };

  return (
    <div>
      <PageHeader
        title="Deliveries"
        description="Orders going out — status, addresses and who updated what."
      />

      {/* Status chips */}
      <div className="mb-4 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Delivery status filter">
        {[{ value: "all", label: "All" }, ...DELIVERY_STATUSES.filter((s) => s !== "not_required").map((s) => ({ value: s, label: deliveryStatusLabel(s) }))].map(
          (option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setStatus(option.value)}
              aria-pressed={status === option.value}
              className={`h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition ${
                status === option.value
                  ? "bg-[var(--navy)] text-white"
                  : "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text)]"
              }`}
            >
              {option.label}
            </button>
          ),
        )}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Search deliveries"
          placeholder="Search customer, reference or address…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leading={<Search className="h-4 w-4" aria-hidden />}
          className="sm:flex-1"
        />
        <Input aria-label="From date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="sm:w-40" />
        <Input aria-label="To date" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="sm:w-40" />
        <Select aria-label="Status" className="sm:w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {DELIVERY_STATUSES.filter((s) => s !== "not_required").map((option) => (
            <option key={option} value={option}>
              {deliveryStatusLabel(option)}
            </option>
          ))}
        </Select>
      </div>

      {query.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <ErrorState
            message="Deliveries couldn't be loaded. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={<Truck className="h-5 w-5" aria-hidden />}
            title={activeFilter ? "No matching deliveries" : "No deliveries yet"}
            description={
              activeFilter
                ? "Try changing your search or status filter."
                : "When a sale is marked delivery-required, it shows up here."
            }
            action={
              activeFilter ? (
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {items.map((delivery) => {
              const sale = delivery.sale;
              const customerName =
                delivery.recipient_name ?? sale?.customer?.full_name ?? sale?.customer_name ?? "Customer";
              const phone = delivery.recipient_phone ?? sale?.customer?.phone_number ?? sale?.customer_phone;
              return (
                <li
                  key={delivery.id}
                  className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/records/${delivery.sale_id}`}
                          className="text-sm font-semibold text-[var(--text)] hover:underline"
                        >
                          {customerName}
                        </Link>
                        <Badge tone={deliveryTone(delivery.status)} dot>
                          {deliveryStatusLabel(delivery.status)}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
                        {sale?.transaction_number ? `${sale.transaction_number} · ` : ""}
                        {formatDate(delivery.expected_delivery_at ?? delivery.created_at, timezone)}
                      </p>
                      <p className="mt-2 text-sm text-[var(--text)]">{delivery.address_snapshot}</p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--text-secondary)]">
                        {delivery.delivered_at && (
                          <span>Delivered {formatDateTime(delivery.delivered_at, timezone)}</span>
                        )}
                        {delivery.updated_by_name && <span>Last update by {delivery.updated_by_name}</span>}
                        {delivery.notes && <span>“{delivery.notes}”</span>}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      {phone && (
                        <div className="flex gap-1.5">
                          <a
                            href={telLink(phone)}
                            aria-label={`Call ${customerName}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--muted)]"
                          >
                            <Phone className="h-4 w-4" aria-hidden />
                          </a>
                          <a
                            href={whatsappLink(phone)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`WhatsApp ${customerName}`}
                            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--muted)]"
                          >
                            <MessageCircle className="h-4 w-4" aria-hidden />
                          </a>
                        </div>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setUpdating(delivery)}>
                        Update status
                      </Button>
                    </div>
                  </div>

                  {(delivery.history?.length ?? 0) > 0 && (
                    <ol className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-3">
                      {delivery.history!.slice(0, 3).map((entry, index) => (
                        <li key={entry.id ?? index} className="flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--green)]" aria-hidden />
                          <span>
                            {deliveryStatusLabel(entry.previous_status ?? "pending")} →{" "}
                            <span className="font-medium text-[var(--text)]">
                              {deliveryStatusLabel(entry.new_status)}
                            </span>{" "}
                            · {formatDateTime(entry.created_at, timezone)}
                            {entry.changed_by_name ? ` · ${entry.changed_by_name}` : ""}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Pagination">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Page {page} of {totalPages} · {total} deliver{total === 1 ? "y" : "ies"}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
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

      {updating && (
        <DeliveryStatusDialog
          open
          onClose={() => setUpdating(null)}
          deliveryId={updating.id}
          currentStatus={updating.status}
          onUpdated={invalidate}
        />
      )}
    </div>
  );
}
