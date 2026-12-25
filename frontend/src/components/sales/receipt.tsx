"use client";

import * as React from "react";
import type { Business, BusinessSettings, Sale } from "@/types/api";
import { brand } from "@/lib/brand";
import { formatDateTime, formatDate } from "@/lib/dates";
import { formatMoney, derivePaymentState } from "@/lib/money";
import { paymentMethodLabel, deliveryStatusLabel, unitLabel, isStandardUnit } from "@/lib/units";
import { Logo } from "@/components/logo";
import { formatPhone } from "@/lib/phone";

/**
 * Printable receipt (PRD §10.1) — also rendered on the transaction detail
 * page and used to build share text. Print CSS hides `.no-print` chrome.
 */
export function Receipt({
  sale,
  business,
  settings,
  className,
}: {
  sale: Sale;
  business: Business | null;
  /** Receipt preferences from business settings (PRD Screen 12). */
  settings?: BusinessSettings | null;
  className?: string;
}) {
  const currency = sale.currency_code ?? business?.currency_code ?? "NGN";
  const state = derivePaymentState(sale);
  const items = sale.items ?? [];
  const showLogo = settings ? settings.receipt_show_logo !== false : true;
  const footerText = settings?.receipt_footer?.trim() || `Thank you for your business · ${brand.name}`;

  return (
    <article
      className={`print-card rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-5 ${className ?? ""}`}
    >
      <header className="flex items-start justify-between gap-4 border-b border-dashed border-[var(--border-strong)] pb-4">
        <div className="flex items-center gap-2.5">
          {showLogo && <Logo size={34} />}
          <div>
            <p className="text-[15px] font-semibold text-[var(--text)]">
              {business?.name ?? brand.name}
            </p>
            {business?.address && (
              <p className="text-[12px] text-[var(--text-secondary)]">{business.address}</p>
            )}
            {business?.phone_number && (
              <p className="text-[12px] text-[var(--text-secondary)]">{formatPhone(business.phone_number)}</p>
            )}
          </div>
        </div>
        <div className="text-right">
          <p className="text-[12px] uppercase tracking-wide text-[var(--text-secondary)]">Receipt</p>
          <p className="font-mono text-[13px] font-semibold text-[var(--text)]">
            {sale.transaction_number}
          </p>
        </div>
      </header>

      <div className="flex justify-between gap-4 border-b border-dashed border-[var(--border-strong)] py-3 text-[13px]">
        <div>
          <p className="text-[var(--text-secondary)]">Date</p>
          <p className="font-medium text-[var(--text)]">{formatDate(sale.sale_date)}</p>
        </div>
        <div>
          <p className="text-[var(--text-secondary)]">Customer</p>
          <p className="font-medium text-[var(--text)]">
            {sale.customer?.full_name ?? sale.customer_name ?? "Walk-in"}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[var(--text-secondary)]">Recorded</p>
          <p className="font-medium text-[var(--text)]">{formatDateTime(sale.created_at)}</p>
        </div>
      </div>

      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-[var(--text-secondary)]">
            <th className="py-2 font-medium">Item</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Price</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={item.id ?? index} className="border-b border-[var(--border)]/60">
              <td className="py-2.5 text-[var(--text)]">{item.product_name_snapshot}</td>
              <td className="py-2.5 text-right text-[var(--text-secondary)]">
                {item.quantity} {isStandardUnit(item.unit) ? unitLabel(item.unit) : item.unit}
              </td>
              <td className="py-2.5 text-right text-[var(--text-secondary)]">
                {formatMoney(item.unit_price, currency)}
              </td>
              <td className="py-2.5 text-right font-medium text-[var(--text)]">
                {formatMoney(item.line_total, currency)}
                {Number(item.discount_amount) > 0 && (
                  <span className="block text-[11px] text-[var(--success)]">
                    −{formatMoney(item.discount_amount, currency)} off
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="mt-3 space-y-1.5 text-[13px]">
        <div className="flex justify-between">
          <dt className="text-[var(--text-secondary)]">Subtotal</dt>
          <dd className="amount text-[var(--text)]">{formatMoney(sale.subtotal, currency)}</dd>
        </div>
        {Number(sale.discount_amount) > 0 && (
          <div className="flex justify-between">
            <dt className="text-[var(--text-secondary)]">Discount</dt>
            <dd className="amount text-[var(--success)]">− {formatMoney(sale.discount_amount, currency)}</dd>
          </div>
        )}
        <div className="flex justify-between border-t border-[var(--border)] pt-1.5">
          <dt className="font-semibold text-[var(--text)]">Total</dt>
          <dd className="amount font-semibold text-[var(--text)]">{formatMoney(sale.total_amount, currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--text-secondary)]">Paid</dt>
          <dd className="amount text-[var(--text)]">{formatMoney(state.amountPaid ?? "0", currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="font-medium text-[var(--text)]">Balance due</dt>
          <dd className="amount font-semibold text-[var(--warning)]">{formatMoney(state.balance ?? "0", currency)}</dd>
        </div>
      </dl>

      {(sale.payments?.length ?? 0) > 0 && (
        <div className="mt-3 border-t border-dashed border-[var(--border-strong)] pt-3 text-[13px]">
          <p className="mb-1.5 text-[var(--text-secondary)]">Payments</p>
          <ul className="space-y-1">
            {sale.payments!.map((payment) => (
              <li key={payment.id} className="flex justify-between text-[var(--text)]">
                <span>
                  {formatDateTime(payment.payment_date)} · {paymentMethodLabel(payment.payment_method)}
                  {payment.payment_reference ? ` · ${payment.payment_reference}` : ""}
                </span>
                <span className="amount">{formatMoney(payment.amount, currency)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {sale.delivery && (
        <div className="mt-3 border-t border-dashed border-[var(--border-strong)] pt-3 text-[13px]">
          <p className="text-[var(--text-secondary)]">Delivery</p>
          <p className="text-[var(--text)]">
            {deliveryStatusLabel(sale.delivery.status)} — {sale.delivery.address_snapshot}
          </p>
        </div>
      )}

      <footer className="mt-4 border-t border-dashed border-[var(--border-strong)] pt-3 text-center text-[12px] text-[var(--text-secondary)]">
        {footerText}
      </footer>
    </article>
  );
}

/** Build a plain-text receipt for sharing (Web Share / WhatsApp). */
export function receiptText(sale: Sale, business: Business | null): string {
  const currency = sale.currency_code ?? business?.currency_code ?? "NGN";
  const state = derivePaymentState(sale);
  const lines: string[] = [];
  lines.push(business?.name ?? brand.name);
  lines.push(`Receipt ${sale.transaction_number}`);
  lines.push(`Date: ${formatDate(sale.sale_date)}`);
  lines.push(`Customer: ${sale.customer?.full_name ?? sale.customer_name ?? "Walk-in"}`);
  lines.push("");
  for (const item of sale.items ?? []) {
    lines.push(
      `${item.product_name_snapshot} — ${item.quantity} × ${formatMoney(item.unit_price, currency)} = ${formatMoney(item.line_total, currency)}`,
    );
  }
  lines.push("");
  lines.push(`Total: ${formatMoney(sale.total_amount, currency)}`);
  lines.push(`Paid: ${formatMoney(state.amountPaid ?? "0", currency)}`);
  lines.push(`Balance: ${formatMoney(state.balance ?? "0", currency)}`);
  return lines.join("\n");
}
