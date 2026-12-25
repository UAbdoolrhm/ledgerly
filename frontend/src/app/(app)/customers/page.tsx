"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, UserPlus, Phone, MessageCircle, ChevronLeft, ChevronRight, Users } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { customerService } from "@/services/customers";
import { cacheCustomers } from "@/offline/cache";
import { makeScope } from "@/offline/types";
import { formatDate } from "@/lib/dates";
import { telLink, whatsappLink } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { Money } from "@/components/money";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { formatPhone } from "@/lib/phone";

const PAGE_SIZE = 25;

export default function CustomersPage() {
  const { business, user } = useAuth();
  const queryClient = useQueryClient();
  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [search, setSearch] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [addOpen, setAddOpen] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  React.useEffect(() => setPage(1), [debounced]);

  const query = useQuery({
    queryKey: ["customers", "list", { q: debounced, page }],
    queryFn: async () => {
      const result = await customerService.list({
        q: debounced || undefined,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      });
      // Cache for offline sale entry (PRD §8.2).
      if (page === 1) {
        void cacheCustomers(makeScope(user?.id, business?.id), result.items).catch(() => undefined);
      }
      return result;
    },
    placeholderData: (previous) => previous,
  });

  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Everyone who buys from your business — with what they owe."
        actions={
          <Button size="sm" onClick={() => setAddOpen(true)} icon={<UserPlus className="h-4 w-4" aria-hidden />}>
            Add customer
          </Button>
        }
      />

      <Input
        aria-label="Search customers"
        placeholder="Search by name or phone…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        leading={<Search className="h-4 w-4" aria-hidden />}
        className="mb-4"
      />

      {query.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <ErrorState
            message="Customers couldn't be loaded. Check your connection and try again."
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden />}
            title={debounced ? "No matching customers" : "No customers yet"}
            description={
              debounced
                ? "Try a different name or phone number."
                : "Add your first customer — or just record a sale and add them inline."
            }
            action={
              <Button onClick={() => setAddOpen(true)} icon={<UserPlus className="h-4 w-4" aria-hidden />}>
                Add customer
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((customer) => (
              <li key={customer.id}>
                <div className="flex h-full flex-col rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
                  <Link href={`/customers/${customer.id}`} className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-sm font-bold text-[var(--green)]">
                        {customer.full_name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-[var(--text)]">
                          {customer.full_name}
                        </span>
                        <span className="block truncate text-[13px] text-[var(--text-secondary)]">
                          {customer.phone_number ? formatPhone(customer.phone_number) : "No phone number"}
                        </span>
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                      <div>
                        <dt className="text-[var(--text-secondary)]">Purchases</dt>
                        <dd>
                          <Money
                            value={customer.total_purchases ?? null}
                            currency={currency}
                            className="block text-sm"
                          />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-secondary)]">Outstanding</dt>
                        <dd>
                          <Money
                            value={customer.outstanding_balance ?? null}
                            currency={currency}
                            className="block text-sm"
                          />
                        </dd>
                      </div>
                    </dl>
                    <p className="mt-2 text-[12px] text-[var(--text-muted)]">
                      Last purchase:{" "}
                      {customer.last_purchase_at ? formatDate(customer.last_purchase_at, timezone) : "—"}
                    </p>
                  </Link>

                  {customer.phone_number && (
                    <div className="mt-3 flex gap-2 border-t border-[var(--border)] pt-3">
                      <a
                        href={telLink(customer.phone_number)}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden /> Call
                      </a>
                      <a
                        href={whatsappLink(customer.phone_number)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between gap-3" aria-label="Pagination">
              <p className="text-[13px] text-[var(--text-secondary)]">
                Page {page} of {totalPages} · {total} customer{total === 1 ? "" : "s"}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} icon={<ChevronLeft className="h-4 w-4" aria-hidden />}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                  Next <ChevronRight className="h-4 w-4" aria-hidden />
                </Button>
              </div>
            </nav>
          )}
        </>
      )}

      <CustomerFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={() => void queryClient.invalidateQueries({ queryKey: ["customers"] })}
      />
    </div>
  );
}
