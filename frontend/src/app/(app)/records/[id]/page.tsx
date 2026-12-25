"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Printer,
  Share2,
  MessageCircle,
  Ban,
  Wallet,
  Truck,
  Phone,
  ArrowLeft,
  RefreshCw,
  History,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useSync } from "@/hooks/use-sync";
import { useBusinessSettings } from "@/hooks/use-business-settings";
import { salesService } from "@/services/sales";
import { derivePaymentState, formatMoney } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/dates";
import { deliveryStatusLabel, paymentStatusLabel, paymentMethodLabel, unitLabel, isStandardUnit } from "@/lib/units";
import { telLink, whatsappLink } from "@/lib/filters";
import { getLocalSales } from "@/offline/queue";
import { deviceReference, makeScope, type LocalSale } from "@/offline/types";
import { PageHeader } from "@/components/shell/app-shell";
import { Receipt, receiptText } from "@/components/sales/receipt";
import { RecordPaymentDialog } from "@/components/records/record-payment-dialog";
import { VoidSaleDialog } from "@/components/records/void-sale-dialog";
import { DeliveryStatusDialog } from "@/components/records/delivery-status-dialog";
import { Badge, deliveryTone, paymentTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState, EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

export default function TransactionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const { business, user } = useAuth();
  const { syncNow, syncing } = useSync();
  const { settings: receiptSettings } = useBusinessSettings(Boolean(business));
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const currency = business?.currency_code ?? "NGN";
  const timezone = business?.timezone;

  const [paymentOpen, setPaymentOpen] = React.useState(false);
  const [voidOpen, setVoidOpen] = React.useState(false);
  const [deliveryOpen, setDeliveryOpen] = React.useState(false);

  const query = useQuery({
    queryKey: ["sale", id],
    queryFn: () => salesService.get(id),
    enabled: Boolean(id),
    retry: false,
  });

  // Pending records created on this device aren't on the server yet.
  const [local, setLocal] = React.useState<LocalSale | null>(null);
  const scope = makeScope(user?.id, business?.id);
  React.useEffect(() => {
    let cancelled = false;
    void getLocalSales()
      .get(id)
      .then((row) => {
        if (!cancelled && row && row.scope === scope) setLocal(row);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id, scope]);

  const sale = query.data;
  const notFound = query.isError && !local;

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["sale", id] });
    void queryClient.invalidateQueries({ queryKey: ["sales"] });
    void queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const shareReceipt = async () => {
    if (!sale) return;
    const text = receiptText(sale, business);
    try {
      if (navigator.share) {
        await navigator.share({ title: `Receipt ${sale.transaction_number}`, text });
      } else {
        await navigator.clipboard.writeText(text);
        toast({ title: "Receipt copied", description: "Paste it anywhere to share.", tone: "success" });
      }
    } catch {
      /* user cancelled the share sheet */
    }
  };

  const shareWhatsApp = () => {
    if (!sale) return;
    const phone = sale.customer?.phone_number ?? sale.customer_phone;
    const link = whatsappLink(phone, receiptText(sale, business));
    if (!link) {
      toast({ title: "No phone number", description: "This customer has no phone number on file.", tone: "warning" });
      return;
    }
    // User-initiated only (PRD §10.1).
    window.open(link, "_blank", "noopener,noreferrer");
  };

  if (query.isLoading && !local) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full rounded-[var(--radius-card)]" />
        <Skeleton className="h-64 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  // ---- Local pending record (offline) ----
  if (!sale && local) {
    return (
      <div>
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="mb-3">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
        <PageHeader
          title={deviceReference(local.local_id)}
          description="Saved on this device — not yet backed up to the server. It gets its transaction number once backed up."
          actions={
            <Badge tone="warning" dot>
              Pending sync
            </Badge>
          }
        />
        <Card>
          <CardContent>
            <p className="text-sm text-[var(--text-secondary)]">
              This sale was recorded while offline. It will be sent to the server automatically —
              never re-enter it, it can&apos;t be duplicated.
            </p>
            {local.error && (
              <p className="mt-3 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-3.5 py-3 text-[13px] font-medium text-[var(--error)]">
                {local.error}
              </p>
            )}
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Date</dt>
                <dd className="font-medium">{formatDate(local.sale_date, timezone)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Total</dt>
                <dd className="amount">{formatMoney(local.total_amount, local.currency_code || currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Balance</dt>
                <dd className="amount">{formatMoney(local.balance, local.currency_code || currency)}</dd>
              </div>
            </dl>
            <div className="mt-5 flex gap-2">
              <Button loading={syncing} onClick={() => void syncNow()} icon={<RefreshCw className="h-4 w-4" aria-hidden />}>
                Try syncing now
              </Button>
              <Button variant="outline" onClick={() => router.push("/records")}>
                Back to records
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <EmptyState
          title="Transaction not found"
          description="It may have been voided, or the link is out of date."
          action={
            <Button variant="outline" onClick={() => router.push("/records")}>
              Back to records
            </Button>
          }
        />
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)]">
        <ErrorState
          message="This transaction couldn't be loaded."
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const state = derivePaymentState(sale);
  const voided = sale.status === "voided";
  const balance = state.balance ?? "0";

  return (
    <div className="pb-10">
      <div className="no-print">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="mb-2 -ml-2">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Button>

        <PageHeader
          title={sale.transaction_number}
          description={`${formatDate(sale.sale_date, timezone)}${sale.created_by_name ? ` · recorded by ${sale.created_by_name}` : ""}`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()} icon={<Printer className="h-4 w-4" aria-hidden />}>
                Print
              </Button>
              <Button variant="outline" size="sm" onClick={() => void shareReceipt()} icon={<Share2 className="h-4 w-4" aria-hidden />}>
                Share
              </Button>
              <Button variant="outline" size="sm" onClick={shareWhatsApp} icon={<MessageCircle className="h-4 w-4" aria-hidden />}>
                WhatsApp
              </Button>
              {!voided && (
                <Button variant="outline" size="sm" onClick={() => setVoidOpen(true)} icon={<Ban className="h-4 w-4" aria-hidden />}>
                  Void
                </Button>
              )}
            </div>
          }
        />

        <div className="mb-4 flex flex-wrap gap-2">
          <Badge tone={paymentTone(state.status)} dot>
            {paymentStatusLabel(state.status)}
          </Badge>
          <Badge tone={deliveryTone(sale.delivery_status)}>{deliveryStatusLabel(sale.delivery_status)}</Badge>
          {voided && <Badge tone="error">Voided</Badge>}
        </div>

        {voided && (
          <div className="mb-4 rounded-[var(--radius-control)] bg-[var(--error-soft)] px-4 py-3 text-[13px] text-[var(--error)]">
            <span className="font-semibold">Voided {sale.voided_at ? formatDate(sale.voided_at, timezone) : ""}</span>
            {sale.void_reason ? ` — ${sale.void_reason}` : ""}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Items */}
            <Card>
              <CardHeader>
                <CardTitle>Items</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-hidden rounded-[var(--radius-control)] border border-[var(--border)]">
                  <table className="w-full text-sm">
                    <thead className="bg-[var(--muted)] text-left text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-2.5">Item</th>
                        <th className="px-3 py-2.5 text-right">Qty</th>
                        <th className="px-3 py-2.5 text-right">Price</th>
                        <th className="px-3 py-2.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {(sale.items ?? []).map((item, index) => (
                        <tr key={item.id ?? index}>
                          <td className="px-3 py-3 font-medium text-[var(--text)]">
                            {item.product_name_snapshot}
                            {item.sku_snapshot && (
                              <span className="ml-1.5 text-[12px] text-[var(--text-muted)]">({item.sku_snapshot})</span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-right text-[var(--text-secondary)]">
                            {item.quantity} {isStandardUnit(item.unit) ? unitLabel(item.unit) : item.unit}
                          </td>
                          <td className="px-3 py-3 text-right text-[var(--text-secondary)]">
                            {formatMoney(item.unit_price, sale.currency_code)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <span className="amount text-[var(--text)]">{formatMoney(item.line_total, sale.currency_code)}</span>
                            {Number(item.discount_amount) > 0 && (
                              <span className="block text-[12px] text-[var(--success)]">
                                − {formatMoney(item.discount_amount, sale.currency_code)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <dl className="mt-4 ml-auto w-full max-w-xs space-y-2 text-sm sm:max-w-sm">
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-secondary)]">Subtotal</dt>
                    <dd className="amount">{formatMoney(sale.subtotal, sale.currency_code)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-secondary)]">Discount</dt>
                    <dd className="amount">− {formatMoney(sale.discount_amount, sale.currency_code)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border)] pt-2">
                    <dt className="font-semibold">Total</dt>
                    <dd className="amount font-semibold">{formatMoney(sale.total_amount, sale.currency_code)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-secondary)]">Paid</dt>
                    <dd className="amount">{formatMoney(state.amountPaid ?? "0", sale.currency_code)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-semibold text-[var(--text)]">Balance due</dt>
                    <dd className="amount font-semibold text-[var(--warning)]">{formatMoney(balance, sale.currency_code)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            {/* Payments */}
            <Card>
              <CardHeader>
                <CardTitle>Payment history</CardTitle>
                {!voided && Number(balance) > 0 && (
                  <Button size="sm" onClick={() => setPaymentOpen(true)} icon={<Wallet className="h-4 w-4" aria-hidden />}>
                    Record payment
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {(sale.payments?.length ?? 0) === 0 ? (
                  <p className="text-sm text-[var(--text-secondary)]">
                    No payments recorded yet — the full amount is outstanding.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {sale.payments!.map((payment) => (
                      <li key={payment.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)]">
                            {paymentMethodLabel(payment.payment_method)}
                            {payment.payment_reference ? ` · ${payment.payment_reference}` : ""}
                          </p>
                          <p className="text-[13px] text-[var(--text-secondary)]">
                            {formatDateTime(payment.payment_date)}
                            {payment.recorded_by_name ? ` · by ${payment.recorded_by_name}` : ""}
                          </p>
                          {payment.notes && (
                            <p className="text-[13px] text-[var(--text-secondary)]">{payment.notes}</p>
                          )}
                        </div>
                        <span className="amount shrink-0 text-sm text-[var(--text)]">
                          {formatMoney(payment.amount, payment.currency_code || sale.currency_code)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            {/* Delivery */}
            {sale.delivery && (
              <Card>
                <CardHeader>
                  <CardTitle>Delivery</CardTitle>
                  <Button variant="outline" size="sm" onClick={() => setDeliveryOpen(true)} icon={<Truck className="h-4 w-4" aria-hidden />}>
                    Update status
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={deliveryTone(sale.delivery.status)} dot>
                      {deliveryStatusLabel(sale.delivery.status)}
                    </Badge>
                    {sale.delivery.expected_delivery_at && (
                      <span className="text-[13px] text-[var(--text-secondary)]">
                        Expected {formatDate(sale.delivery.expected_delivery_at, timezone)}
                      </span>
                    )}
                    {sale.delivery.delivered_at && (
                      <span className="text-[13px] text-[var(--text-secondary)]">
                        Delivered {formatDateTime(sale.delivery.delivered_at, timezone)}
                      </span>
                    )}
                  </div>
                  <p className="mt-3 text-sm text-[var(--text)]">{sale.delivery.address_snapshot}</p>
                  {sale.delivery.recipient_phone && (
                    <a
                      href={telLink(sale.delivery.recipient_phone)}
                      className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--green)] hover:underline"
                    >
                      <Phone className="h-3.5 w-3.5" aria-hidden />
                      {sale.delivery.recipient_phone}
                    </a>
                  )}
                  {sale.delivery.notes && (
                    <p className="mt-2 text-[13px] text-[var(--text-secondary)]">{sale.delivery.notes}</p>
                  )}

                  {(sale.delivery.history?.length ?? 0) > 0 && (
                    <ol className="mt-4 space-y-2.5 border-t border-[var(--border)] pt-4">
                      {sale.delivery.history!.map((entry, index) => (
                        <li key={entry.id ?? index} className="flex items-start gap-2.5 text-[13px]">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--green)]" aria-hidden />
                          <span>
                            <span className="font-medium text-[var(--text)]">
                              {deliveryStatusLabel(entry.previous_status ?? "pending")} →{" "}
                              {deliveryStatusLabel(entry.new_status)}
                            </span>
                            <span className="block text-[var(--text-secondary)]">
                              {formatDateTime(entry.created_at, timezone)}
                              {entry.changed_by_name ? ` · ${entry.changed_by_name}` : ""}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Audit history */}
            {(sale.status_history?.length ?? 0) > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <History className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden />
                    History
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ol className="space-y-2.5">
                    {sale.status_history!.map((entry, index) => (
                      <li key={entry.id ?? index} className="text-[13px]">
                        <span className="font-medium text-[var(--text)]">
                          {entry.previous_status ?? "created"} → {entry.new_status}
                        </span>
                        {entry.reason && <span className="text-[var(--text-secondary)]"> — {entry.reason}</span>}
                        <span className="block text-[var(--text-secondary)]">
                          {formatDateTime(entry.created_at, timezone)}
                          {entry.changed_by_name ? ` · ${entry.changed_by_name}` : ""}
                        </span>
                      </li>
                    ))}
                  </ol>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Side column: customer + receipt */}
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Customer</CardTitle>
              </CardHeader>
              <CardContent>
                {sale.customer || sale.customer_name ? (
                  <>
                    <p className="text-sm font-semibold text-[var(--text)]">
                      {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in"}
                    </p>
                    {(sale.customer?.phone_number ?? sale.customer_phone) && (
                      <div className="mt-2 flex gap-2">
                        <a
                          href={telLink(sale.customer?.phone_number ?? sale.customer_phone)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] px-3 text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden /> Call
                        </a>
                        <a
                          href={whatsappLink(sale.customer?.phone_number ?? sale.customer_phone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] px-3 text-[13px] font-semibold text-[var(--text)] hover:bg-[var(--muted)]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                        </a>
                      </div>
                    )}
                    {sale.customer_id && (
                      <Link
                        href={`/customers/${sale.customer_id}`}
                        className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-[var(--green)] hover:underline"
                      >
                        View customer profile
                      </Link>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[var(--text-secondary)]">Walk-in customer — no details recorded.</p>
                )}
              </CardContent>
            </Card>

            {sale.notes && (
              <Card>
                <CardHeader>
                  <CardTitle>Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-[var(--text-secondary)]">{sale.notes}</p>
                </CardContent>
              </Card>
            )}

            {/* Receipt (print target) */}
            <div id="receipt">
              <Receipt sale={sale} business={business} settings={receiptSettings} />
            </div>
          </div>
        </div>
      </div>

      <RecordPaymentDialog
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        saleId={sale.id}
        balance={balance}
        currency={sale.currency_code || currency}
        onRecorded={invalidate}
      />
      <VoidSaleDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        saleId={sale.id}
        onVoided={invalidate}
      />
      {sale.delivery && (
        <DeliveryStatusDialog
          open={deliveryOpen}
          onClose={() => setDeliveryOpen(false)}
          deliveryId={sale.delivery.id}
          currentStatus={sale.delivery.status}
          onUpdated={invalidate}
        />
      )}
    </div>
  );
}
