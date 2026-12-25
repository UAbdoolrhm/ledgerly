/** Sale / product units of measurement (PRD §4.6 Screen 8). */
export const STANDARD_UNITS = [
  "piece",
  "yard",
  "metre",
  "kilogram",
  "bag",
  "carton",
  "litre",
  "dozen",
] as const;

export type StandardUnit = (typeof STANDARD_UNITS)[number];

/** Units offered in pickers. "custom" lets the user type their own. */
export const UNIT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  ...STANDARD_UNITS.map((u) => ({ value: u, label: unitLabel(u) })),
  { value: "custom", label: "Custom unit…" },
];

export function unitLabel(unit: string): string {
  const labels: Record<string, string> = {
    piece: "Piece",
    yard: "Yard",
    metre: "Metre",
    kilogram: "Kilogram",
    bag: "Bag",
    carton: "Carton",
    litre: "Litre",
    dozen: "Dozen",
  };
  return labels[unit] ?? unit;
}

export function isStandardUnit(unit: string): unit is StandardUnit {
  return (STANDARD_UNITS as readonly string[]).includes(unit);
}

/** Payment methods offered in the UI (backend validates independently). */
export const PAYMENT_METHODS = [
  "cash",
  "transfer",
  "card",
  "pos",
  "mobile_money",
  "cheque",
  "other",
] as const;

export function paymentMethodLabel(method: string): string {
  const labels: Record<string, string> = {
    cash: "Cash",
    transfer: "Bank transfer",
    card: "Card",
    pos: "POS",
    mobile_money: "Mobile money",
    cheque: "Cheque",
    other: "Other",
  };
  return labels[method] ?? method;
}

/** Delivery statuses (PRD §4.6 Screen 10). */
export const DELIVERY_STATUSES = [
  "not_required",
  "pending",
  "preparing",
  "dispatched",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];

export function deliveryStatusLabel(status: string | null | undefined): string {
  const labels: Record<string, string> = {
    not_required: "Not required",
    pending: "Pending",
    preparing: "Preparing",
    dispatched: "Dispatched",
    delivered: "Delivered",
    failed: "Failed",
    cancelled: "Cancelled",
  };
  if (!status) return "—";
  return labels[status] ?? status;
}

/**
 * Standard status vocabulary (PRD §5.9) — must match the backend
 * (schemas/sale.py PAYMENT_STATUSES, SALE_STATUSES; schemas/delivery.py).
 * There is no "refunded" status: refunds are out of the MVP (PRD §5.2).
 */
export const PAYMENT_STATUSES = ["unpaid", "partially_paid", "paid"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const SALE_STATUSES = ["draft", "completed", "voided"] as const;
export const PAYMENT_RECORD_STATUSES = ["recorded", "voided"] as const;

export function paymentStatusLabel(status: string | null | undefined): string {
  const labels: Record<string, string> = {
    unpaid: "Unpaid",
    partially_paid: "Partially paid",
    paid: "Paid",
    voided: "Voided",
  };
  if (!status) return "—";
  return labels[status] ?? status;
}

/** Business types offered during onboarding (free text allowed via "Other"). */
export const BUSINESS_TYPES = [
  "Fashion & textiles",
  "Clothing & accessories",
  "Provision store",
  "Grocery & food",
  "Wholesale & distribution",
  "Pharmacy",
  "Electronics",
  "Home & furniture",
  "Beauty & cosmetics",
  "Hardware & building materials",
  "Restaurant & catering",
  "Other",
] as const;

/** Common currencies for the onboarding picker. */
export const CURRENCY_OPTIONS = [
  { value: "NGN", label: "NGN — Nigerian Naira (₦)" },
  { value: "USD", label: "USD — US Dollar ($)" },
  { value: "GBP", label: "GBP — British Pound (£)" },
  { value: "EUR", label: "EUR — Euro (€)" },
  { value: "GHS", label: "GHS — Ghana Cedi (₵)" },
  { value: "KES", label: "KES — Kenyan Shilling (KSh)" },
  { value: "ZAR", label: "ZAR — South African Rand (R)" },
] as const;

export const TIMEZONE_OPTIONS = [
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Johannesburg",
  "Africa/Cairo",
  "Europe/London",
  "America/New_York",
  "Asia/Dubai",
] as const;
