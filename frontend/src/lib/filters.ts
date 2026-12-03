/**
 * Pure search / filter / sort helpers used by Records, Customers,
 * Products, Payments and Deliveries. Kept side-effect free for testing.
 */

/** Normalize a phone number for loose matching: digits only, no leading zeros. */
export function normalizePhone(value: string | null | undefined): string {
  if (!value) return "";
  let digits = value.replace(/\D/g, "");
  // Drop a leading country-code style zero for loose NG matching.
  if (digits.length > 10 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** Case-insensitive substring match across any number of fields. */
export function matchesSearch(
  query: string,
  fields: Array<string | null | undefined>,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const qDigits = q.replace(/\D/g, "");
  for (const field of fields) {
    if (!field) continue;
    const lower = field.toLowerCase();
    if (lower.includes(q)) return true;
    // Also match when the query is mostly digits and matches inside a phone field.
    if (qDigits.length >= 3 && normalizePhone(field).includes(qDigits.replace(/^0+/, ""))) {
      return true;
    }
  }
  return false;
}

export type SortDirection = "asc" | "desc";

export interface SortSpec<T> {
  key: keyof T | ((row: T) => string | number | null | undefined);
  direction: SortDirection;
}

function sortValue<T>(row: T, key: SortSpec<T>["key"]): string | number | null | undefined {
  if (typeof key === "function") return key(row);
  return row[key] as string | number | null | undefined;
}

/** Sort a copy of the list. Numbers sort numerically, strings by locale. */
export function sortRows<T>(rows: T[], spec: SortSpec<T>): T[] {
  const dir = spec.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = sortValue(a, spec.key);
    const bv = sortValue(b, spec.key);
    if (av === bv) return 0;
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
    return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
  });
}

export interface DateRangeFilter {
  from?: string;
  to?: string;
}

/** Compare a YYYY-MM-DD value against an inclusive range. Empty bounds pass. */
export function withinDateRange(
  value: string | null | undefined,
  range: DateRangeFilter | undefined,
): boolean {
  if (!range || (!range.from && !range.to)) return true;
  if (!value) return false;
  const day = value.slice(0, 10);
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

/** Offset-based pagination slice. */
export function paginate<T>(rows: T[], page: number, pageSize: number): T[] {
  const start = Math.max(0, (page - 1) * pageSize);
  return rows.slice(start, start + pageSize);
}

export interface SalesFilterState {
  search: string;
  from?: string;
  to?: string;
  paymentStatus?: string;
  deliveryStatus?: string;
}

export interface FilterableSale {
  transaction_number: string;
  sale_date: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  payment_status?: string | null;
  delivery_status?: string | null;
}

/** True when a sale matches every active filter. */
export function saleMatchesFilters(sale: FilterableSale, filters: SalesFilterState): boolean {
  if (!matchesSearch(filters.search, [sale.transaction_number, sale.customer_name, sale.customer_phone])) {
    return false;
  }
  if (!withinDateRange(sale.sale_date, { from: filters.from, to: filters.to })) return false;
  if (filters.paymentStatus && filters.paymentStatus !== "all") {
    const status = sale.payment_status ?? "unpaid";
    // "partial" also matches the API's partially_paid spelling.
    const wanted = filters.paymentStatus === "partial" ? "partial" : filters.paymentStatus;
    const normalized = status === "partially_paid" ? "partial" : status;
    if (normalized !== wanted) return false;
  }
  if (filters.deliveryStatus && filters.deliveryStatus !== "all") {
    if ((sale.delivery_status ?? "not_required") !== filters.deliveryStatus) return false;
  }
  return true;
}

/** Count of active (non-default) filters — used for the filter chip badge. */
export function activeFilterCount(filters: SalesFilterState): number {
  let n = 0;
  if (filters.search.trim()) n++;
  if (filters.from || filters.to) n++;
  if (filters.paymentStatus && filters.paymentStatus !== "all") n++;
  if (filters.deliveryStatus && filters.deliveryStatus !== "all") n++;
  return n;
}

/** Build a wa.me deep link from a phone number and message (user-initiated only). */
export function whatsappLink(phone: string | null | undefined, message = ""): string {
  let digits = (phone ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  // Convert local formats (0803…, 803…) to international without duplicating the code.
  if (digits.startsWith("0")) digits = `234${digits.slice(1)}`;
  else if (digits.length === 10 && !digits.startsWith("234")) digits = `234${digits}`;
  else if (digits.startsWith("00")) digits = digits.slice(2);
  const text = message ? `?text=${encodeURIComponent(message)}` : "";
  return `https://wa.me/${digits}${text}`;
}

/** tel: link. */
export function telLink(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  if (!digits) return "";
  return `tel:+${digits.startsWith("0") ? `234${digits.slice(1)}` : digits}`;
}

/** Download text content as a file (CSV export etc.). */
export function downloadFile(filename: string, content: string, mime = "text/csv;charset=utf-8"): void {
  if (typeof document === "undefined") return;
  const blob = new Blob(["\uFEFF" + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Escape one CSV cell. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serialize rows to CSV. */
export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) lines.push(row.map(csvCell).join(","));
  return lines.join("\r\n");
}
