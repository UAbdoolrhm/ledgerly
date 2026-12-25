"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Pencil,
  Phone,
  MessageCircle,
  ReceiptText,
  BellRing,
  FileText,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { customerService } from "@/services/customers";
import { salesService } from "@/services/sales";
import { errorMessage } from "@/services/client";
import { formatMoney } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { paymentStatusLabel } from "@/lib/units";
import { telLink, whatsappLink } from "@/lib/filters";
import { PageHeader } from "@/components/shell/app-shell";
import { Money } from "@/components/money";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { ReminderDialog } from "@/components/customers/reminder-dialog";
import { formatPhone } from "@/lib/phone";
import { Badge, paymentTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

export default function CustomerProfilePage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { business } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [archiving, setArchiving] = React.useState(false);
  const [reminderOpen, setReminderOpen] = React.useState(false);

  const customerQuery = useQuery({
    queryKey: ["customer", id],
    queryFn: () => customerService.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  const summaryQuery = useQuery({
    queryKey: ["customer-summary", id],
    queryFn: () => customerService.summary(id),
    enabled: Boolean(id),
    retry: false,
  });

  const salesQuery = useQuery({
    queryKey: ["sales", "by-customer", id],
    queryFn: () => salesService.list({ customer_id: id, limit: 50 }),
    enabled: Boolean(id),
  });

  const customer = customerQuery.data;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["customer", id] });
    void queryClient.invalidateQueries({ queryKey: ["customers"] });
    void queryClient.invalidateQueries({ queryKey: ["sales"] });
  };

  const setArchived = async (archived: boolean) => {
    setArchiving(true);
    try {
      if (archived) {
        await customerService.archive(id);
      } else {
        await customerService.restore(id);
      }
      toast({
        title: archived ? "Customer archived" : "Customer restored",
        description: archived ? "They're hidden from search but their history is kept." : "They're back in your customer list.",
        tone: "success",
      });
      invalidate();
      setArchiveOpen(false);
    } catch (error) {
      toast({ title: "Could not update customer", description: errorMessage(error), tone: "error" });
    } finally {
      setArchiving(false);
    }
  };

  if (customerQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-28 w-full rounded-[var(--radius-card)]" />
        <Skeleton className="h-40 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  if (customerQuery.isError || !customer) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <ErrorState
          message="This customer couldn't be loaded."
          onRetry={() => void customerQuery.refetch()}
        />
      </div>
    );
  }

  const phone = customer.phone_number;
  const sales = salesQuery.data?.items ?? [];
  const archived = Boolean(customer.archived_at);

  return (
    <div>
      <Button variant="ghost" size="sm" onClick={() => router.back()} className="mb-2 -ml-2">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back
      </Button>

      <PageHeader
        title={customer.full_name}
        description={[
          phone ? formatPhone(phone) : "No phone number",
          customer.email ?? null,
          (summaryQuery.data?.most_recent_purchase ?? customer.last_purchase_at)
            ? `Last purchase ${formatDate((summaryQuery.data?.most_recent_purchase ?? customer.last_purchase_at)!, timezone)}`
            : "No purchases yet",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            {phone && (
              <a
                href={telLink(phone)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--green)] px-3.5 text-sm font-semibold text-white"
              >
                <Phone className="h-4 w-4" aria-hidden /> Call
              </a>
            )}
            {phone && (
              <a
                href={whatsappLink(phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
              </a>
            )}
            {Number(summaryQuery.data?.outstanding_balance ?? customer.outstanding_balance ?? 0) > 0 && (
              <Button variant="outline" size="sm" onClick={() => setReminderOpen(true)} icon={<BellRing className="h-4 w-4" aria-hidden />}>
                Send reminder
              </Button>
            )}
            <Link
              href={`/customers/${id}/statement`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] px-3.5 text-sm font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
            >
              <FileText className="h-4 w-4" aria-hidden /> Statement
            </Link>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} icon={<Pencil className="h-4 w-4" aria-hidden />}>
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setArchiveOpen(true)}
              icon={
                archived ? (
                  <ArchiveRestore className="h-4 w-4" aria-hidden />
                ) : (
                  <Archive className="h-4 w-4" aria-hidden />
                )
              }
            >
              {archived ? "Restore" : "Archive"}
            </Button>
          </div>
        }
      />

      {archived && (
        <div className="mb-4 rounded-[var(--radius-control)] bg-[var(--warning-soft)] px-4 py-3 text-[13px] font-medium text-[var(--warning)]">
          This customer is archived. Their history is kept — restore them to use them again.
        </div>
      )}

      {summaryQuery.data?.last_reminder_at && (
        <p className="mb-3 text-[13px] text-[var(--text-secondary)]">
          Last reminder prepared {formatDateTime(summaryQuery.data.last_reminder_at, timezone)}
        </p>
      )}

      <ReminderDialog
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        customerId={id}
        phone={phone}
        onPrepared={() => void queryClient.invalidateQueries({ queryKey: ["customer-summary", id] })}
      />

      {/* Summary */}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SummaryCard label="Total purchases" value={summaryQuery.data?.total_purchases ?? customer.total_purchases} currency={currency} />
        <SummaryCard label="Outstanding" value={summaryQuery.data?.outstanding_balance ?? customer.outstanding_balance} currency={currency} tone="warning" />
        <SummaryCard label="Total paid" value={summaryQuery.data?.total_amount_paid ?? null} currency={currency} tone="success" />
        <SummaryCard label="Purchases" raw={String(summaryQuery.data?.sale_count ?? sales.length)} />
      </div>

      <Tabs defaultValue="purchases">
        <TabsList>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
          {customer.notes && <TabsTrigger value="notes">Notes</TabsTrigger>}
        </TabsList>

        <TabsContent value="purchases">
          <Card>
            <CardHeader>
              <CardTitle>Purchase history</CardTitle>
            </CardHeader>
            <CardContent>
              {salesQuery.isLoading ? (
                <div className="space-y-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-14 w-full" />
                  ))}
                </div>
              ) : sales.length === 0 ? (
                <EmptyState
                  icon={<ReceiptText className="h-5 w-5" aria-hidden />}
                  title="No purchases yet"
                  description="Sales recorded for this customer will appear here."
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {sales.map((sale) => {
                    const balance = Number(sale.balance ?? 0);
                    return (
                      <li key={sale.id}>
                        <Link
                          href={`/records/${sale.id}`}
                          className="flex items-center justify-between gap-3 py-3 hover:bg-[var(--muted)]/60"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-[var(--text)]">
                              {sale.transaction_number}
                            </span>
                            <span className="block text-[13px] text-[var(--text-secondary)]">
                              {formatDate(sale.sale_date, timezone)} ·{" "}
                              {balance > 0
                                ? `${formatMoney(sale.balance, sale.currency_code ?? currency)} due`
                                : "Fully paid"}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <Badge tone={paymentTone(sale.payment_status ?? "unpaid")} dot>
                              {paymentStatusLabel(sale.payment_status ?? "unpaid")}
                            </Badge>
                            <Money value={sale.total_amount} currency={sale.currency_code ?? currency} className="text-sm" />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="details">
          <Card>
            <CardHeader>
              <CardTitle>Customer details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="space-y-3 text-sm">
                <DetailRow label="Full name" value={customer.full_name} />
                <DetailRow label="Phone" value={phone ?? "—"} />
                <DetailRow label="Email" value={customer.email ?? "—"} />
                <DetailRow label="Address" value={customer.address ?? "—"} />
                <DetailRow label="Created" value={formatDate(customer.created_at, timezone)} />
              </dl>
            </CardContent>
          </Card>
        </TabsContent>

        {customer.notes && (
          <TabsContent value="notes">
            <Card>
              <CardHeader>
                <CardTitle>Notes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{customer.notes}</p>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      <CustomerFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        customerId={customer.id}
        defaultValues={{
          full_name: customer.full_name,
          phone_number: customer.phone_number ?? "",
          email: customer.email ?? "",
          address: customer.address ?? "",
          notes: customer.notes ?? "",
        }}
        onSaved={invalidate}
      />

      <Dialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={archived ? "Restore this customer?" : "Archive this customer?"}
        description={
          archived
            ? "They'll be available again when recording sales."
            : "They're hidden from search, but their purchase history and balances are kept."
        }
        dismissible={!archiving}
        footer={
          <>
            <Button variant="outline" onClick={() => setArchiveOpen(false)} disabled={archiving}>
              Cancel
            </Button>
            <Button
              variant={archived ? "primary" : "danger"}
              loading={archiving}
              onClick={() => void setArchived(!archived)}
            >
              {archived ? "Restore" : "Archive"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--text-secondary)]">
          You can undo this at any time from this page.
        </p>
      </Dialog>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  raw,
  currency,
  tone = "default",
}: {
  label: string;
  value?: string | null;
  raw?: string;
  currency?: string;
  tone?: "default" | "warning" | "success";
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-card)]">
      <p className="text-[13px] text-[var(--text-secondary)]">{label}</p>
      {raw !== undefined ? (
        <p className="mt-1 text-lg font-semibold tabular-nums text-[var(--text)]">{raw}</p>
      ) : (
        <Money
          value={value ?? null}
          currency={currency}
          className="mt-1 block text-lg"
          valueClassName={
            tone === "warning"
              ? "text-[var(--warning)]"
              : tone === "success"
                ? "text-[var(--success)]"
                : "text-[var(--text)]"
          }
        />
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-[var(--border)] pb-2.5 last:border-0">
      <dt className="text-[var(--text-secondary)]">{label}</dt>
      <dd className="text-right font-medium text-[var(--text)]">{value}</dd>
    </div>
  );
}
