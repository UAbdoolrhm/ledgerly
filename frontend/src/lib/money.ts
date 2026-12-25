import Decimal from "decimal.js";

/**
 * Centralized money handling.
 *
 * All arithmetic uses decimal.js (never binary floats) and results are
 * quantized to 2 decimal places (matching NUMERIC(14,2) columns).
 * API NUMERIC values arrive as strings and are parsed as such.
 */
Decimal.set({
  precision: 30,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyValue = string | number | Decimal | null | undefined;

const currencyFormatters = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string, locale: string): Intl.NumberFormat {
  const key = `${locale}:${currency}`;
  let f = currencyFormatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        currencyDisplay: "narrowSymbol",
      });
    } catch {
      // Unknown currency code — fall back to plain number + code.
      f = new Intl.NumberFormat(locale, {
        style: "decimal",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    currencyFormatters.set(key, f);
  }
  return f;
}

const plainFormatters = new Map<string, Intl.NumberFormat>();

/** Parse any money-ish value into a Decimal (0 for empty/invalid). */
export function toDecimal(value: MoneyValue): Decimal {
  if (value instanceof Decimal) return value;
  if (value === null || value === undefined || value === "") return new Decimal(0);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return new Decimal(0);
    // Convert via string to avoid binary-float artifacts (0.1 -> "0.1").
    return new Decimal(String(value));
  }
  try {
    const d = new Decimal(value.trim());
    return d.isFinite() ? d : new Decimal(0);
  } catch {
    return new Decimal(0);
  }
}

/** Quantize to 2 decimal places (money). */
export function money(value: MoneyValue): Decimal {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/** Quantize to 3 decimal places (quantities: yards, kg, etc.). */
export function qty(value: MoneyValue): Decimal {
  return toDecimal(value).toDecimalPlaces(3, Decimal.ROUND_HALF_UP);
}

/** Convert a Decimal (or money-ish value) to a canonical string for the API. */
export function moneyToString(value: MoneyValue): string {
  return money(value).toFixed(2);
}

export function qtyToString(value: MoneyValue): string {
  return qty(value).toFixed(3).replace(/\.?0+$/, (m) => (m.includes(".") ? "" : m));
}

export interface FormatMoneyOptions {
  locale?: string;
  /** Omit the currency symbol (rarely needed). */
  hideSymbol?: boolean;
  /** Force a fixed number fraction digits. Defaults to 2. */
  fractionDigits?: number;
}

/**
 * Format an amount for display. Uses Intl.NumberFormat with the
 * business currency; the result renders with tabular numerals
 * (apply `.money` / `tabular-nums` class).
 */
export function formatMoney(
  amount: MoneyValue,
  currency: string = "NGN",
  options: FormatMoneyOptions = {},
): string {
  const { locale = "en-NG", hideSymbol = false, fractionDigits } = options;
  const value = money(amount);
  if (hideSymbol) {
    const key = `${locale}:${fractionDigits ?? 2}`;
    let f = plainFormatters.get(key);
    if (!f || fractionDigits !== undefined) {
      f = new Intl.NumberFormat(locale, {
        minimumFractionDigits: fractionDigits ?? 2,
        maximumFractionDigits: fractionDigits ?? 2,
      });
      plainFormatters.set(key, f);
    }
    return f.format(value.toNumber());
  }
  if (fractionDigits !== undefined) {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(value.toNumber());
  }
  return getFormatter(currency, locale).format(value.toNumber());
}

/** Plain number (no currency symbol) — for quantities. */
export function formatNumber(value: MoneyValue, locale = "en-NG", maxFractionDigits = 3): string {
  const v = toDecimal(value);
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(v.toNumber());
}

/** Parse a user-typed money string ("₦1,200.50", "1200.5") into a canonical API string. */
export function parseMoneyInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  if (!cleaned || cleaned === "." || cleaned === "-") return "0.00";
  return moneyToString(cleaned);
}

export function isPositive(value: MoneyValue): boolean {
  return money(value).gt(0);
}

export function clampNonNegative(value: MoneyValue): Decimal {
  const v = money(value);
  return v.isNegative() ? new Decimal(0) : v;
}

// ---------------------------------------------------------------------------
// Sale totals — the single calculation authority for the New Sale screen and
// any place totals are recomputed locally.
// ---------------------------------------------------------------------------

export interface SaleLineInput {
  quantity: MoneyValue;
  unitPrice: MoneyValue;
  discount?: MoneyValue;
}

export interface SaleLineTotals {
  /** quantity × unitPrice (pre-discount) */
  gross: string;
  /** max(0, gross − line discount) */
  net: string;
}

export interface SaleTotals {
  lines: SaleLineTotals[];
  subtotal: string;
  orderDiscount: string;
  total: string;
  amountPaid: string;
  /** max(0, total − amountPaid) */
  balance: string;
}

export interface ComputeSaleTotalsInput {
  items: SaleLineInput[];
  orderDiscount?: MoneyValue;
  amountPaid?: MoneyValue;
}

/**
 * line_gross   = quantity × unit_price
 * line_net     = max(0, line_gross − line_discount)
 * subtotal     = Σ line_net
 * total        = max(0, subtotal − order_discount)
 * balance      = max(0, total − amount_paid)
 */
export function computeSaleTotals(input: ComputeSaleTotalsInput): SaleTotals {
  const lines: SaleLineTotals[] = [];
  let subtotal = new Decimal(0);

  for (const item of input.items) {
    const gross = qty(item.quantity).times(toDecimal(item.unitPrice));
    const discount = clampNonNegative(item.discount ?? 0);
    const net = gross.minus(discount);
    const netFinal = net.isNegative() ? new Decimal(0) : net;
    const netMoney = netFinal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    lines.push({ gross: gross.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2), net: netMoney.toFixed(2) });
    subtotal = subtotal.plus(netMoney);
  }

  const subtotalMoney = subtotal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const orderDiscount = clampNonNegative(input.orderDiscount ?? 0);
  const afterDiscount = subtotalMoney.minus(orderDiscount);
  const total = afterDiscount.isNegative() ? new Decimal(0) : afterDiscount;
  const totalMoney = total.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  const paid = clampNonNegative(input.amountPaid ?? 0);
  const rawBalance = totalMoney.minus(paid);
  const balance = rawBalance.isNegative() ? new Decimal(0) : rawBalance;

  return {
    lines: lines.map((l) => ({ gross: l.gross, net: l.net })),
    subtotal: subtotalMoney.toFixed(2),
    orderDiscount: orderDiscount.toFixed(2),
    total: totalMoney.toFixed(2),
    amountPaid: paid.toFixed(2),
    balance: balance.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
  };
}

/** Net paid across a payment list (positive, recorded payments only). */
export function sumPayments(payments: Array<{ amount: MoneyValue; status?: string | null }>): Decimal {
  return payments
    .filter((p) => (p.status ?? "recorded") !== "voided")
    .reduce((acc, p) => acc.plus(money(p.amount)), new Decimal(0));
}

/**
 * Derive paid/balance/payment-status for a sale.
 * Returns nulls when the API provided no payment information at all —
 * callers must show "—" rather than inventing numbers.
 */
export function derivePaymentState(
  sale: {
    total_amount: MoneyValue;
    amount_paid?: MoneyValue | null;
    balance?: MoneyValue | null;
    payment_status?: string | null;
    payments?: Array<{ amount: MoneyValue; status?: string | null }> | null;
  },
): { amountPaid: string | null; balance: string | null; status: string | null } {
  const total = money(sale.total_amount);
  let paid: Decimal | null = null;
  if (sale.amount_paid !== undefined && sale.amount_paid !== null) {
    paid = money(sale.amount_paid);
  } else if (sale.payments && sale.payments.length > 0) {
    paid = sumPayments(sale.payments);
  }
  if (paid === null) {
    return {
      amountPaid: null,
      balance: sale.balance !== undefined && sale.balance !== null ? money(sale.balance).toFixed(2) : null,
      status: sale.payment_status ?? null,
    };
  }
  const balanceRaw = total.minus(paid);
  const balance = balanceRaw.isNegative() ? new Decimal(0) : balanceRaw;
  const status =
    sale.payment_status ??
    (paid.isZero() ? "unpaid" : balance.isZero() ? "paid" : "partially_paid");
  return { amountPaid: paid.toFixed(2), balance: balance.toFixed(2), status };
}
