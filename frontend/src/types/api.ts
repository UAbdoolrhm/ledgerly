/**
 * API types — coded strictly to PRD §7.
 *
 * NUMERIC money columns arrive as strings (e.g. "12500.00") and are
 * handled with helpers from `@/lib/money`.
 */

// ---------------------------------------------------------------------------
// Envelopes
// ---------------------------------------------------------------------------

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

/** Standard list envelope (offset pagination). */
export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface ListQuery {
  limit?: number;
  offset?: number;
  q?: string;
  sort?: string;
}

// ---------------------------------------------------------------------------
// Auth (§7.3)
// ---------------------------------------------------------------------------

export type UserRole = "owner" | "admin" | "staff" | "viewer";

export interface User {
  id: string;
  full_name: string;
  email: string | null;
  phone_number: string | null;
  is_active?: boolean;
  created_at?: string;
}

export interface AuthMe {
  user: User;
  /** Active business membership context, when resolved by the backend. */
  business_id?: string | null;
  role?: UserRole | null;
}

export interface RegisterInput {
  full_name: string;
  email: string;
  password: string;
  phone_number?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

// ---------------------------------------------------------------------------
// Business (§7.4)
// ---------------------------------------------------------------------------

export interface Business {
  id: string;
  name: string;
  business_type: string;
  owner_user_id?: string;
  phone_number: string | null;
  email: string | null;
  address: string | null;
  logo_url: string | null;
  currency_code: string;
  timezone: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface BusinessSettings {
  receipt_footer: string | null;
  receipt_show_logo: boolean;
  default_payment_method: string | null;
  low_stock_alert_enabled: boolean;
  notification_preferences: Record<string, boolean>;
}

export interface BusinessMember {
  id: string;
  user_id: string;
  business_id: string;
  role: UserRole;
  status: "invited" | "active" | "suspended";
  full_name?: string;
  email?: string;
  created_at?: string;
}

export interface CreateBusinessInput {
  name: string;
  business_type: string;
  owner_display_name?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  currency_code?: string;
  timezone?: string;
}

/** Partial update for PATCH /businesses/current (null clears a field). */
export interface BusinessUpdateInput {
  name?: string;
  business_type?: string;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
  logo_url?: string | null;
  currency_code?: string;
  timezone?: string;
}

// ---------------------------------------------------------------------------
// Customers (§7.5)
// ---------------------------------------------------------------------------

export interface Customer {
  id: string;
  business_id?: string;
  full_name: string;
  phone_number: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  archived_at?: string | null;
}

export interface CustomerSummary extends Customer {
  total_purchases?: string | null;
  outstanding_balance?: string | null;
  last_purchase_at?: string | null;
}

/** GET /customers/{id}/summary (backend CustomerSummaryOut). */
export interface CustomerSummaryTotals {
  total_purchases: string;
  total_amount_paid: string;
  outstanding_balance: string;
  sale_count: number;
  most_recent_purchase?: string | null;
  /** When a balance reminder was last prepared (PRD §10.3). */
  last_reminder_at?: string | null;
}

/** GET /customers/{id}/statement (PRD §10.3). */
export interface StatementEntry {
  date: string;
  type: "sale" | "payment";
  reference: string;
  sale_id: string;
  description: string;
  charge: string;
  credit: string;
  balance: string;
}

export interface CustomerStatement {
  customer: Customer;
  business: {
    name: string;
    phone_number: string | null;
    email: string | null;
    address: string | null;
    currency_code: string;
  };
  date_from: string | null;
  date_to: string;
  opening_balance: string;
  total_charges: string;
  total_credits: string;
  closing_balance: string;
  entries: StatementEntry[];
  generated_at: string;
}

/** POST /customers/{id}/reminders — prepared, never sent by the server. */
export interface PreparedReminder {
  customer_id: string;
  balance: string;
  currency_code: string;
  message: string;
  whatsapp_url: string | null;
  prepared_at: string;
}

export interface CustomerInput {
  full_name: string;
  phone_number?: string | null;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Products (§7.6)
// ---------------------------------------------------------------------------

export interface ProductCategory {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  category_name?: string | null;
  name: string;
  description: string | null;
  sku: string | null;
  selling_price: string;
  cost_price: string | null;
  unit: string;
  stock_quantity: string | null;
  track_inventory: boolean;
  image_url: string | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  archived_at?: string | null;
}

export interface ProductInput {
  name: string;
  category_id?: string | null;
  description?: string | null;
  sku?: string | null;
  selling_price: string;
  cost_price?: string | null;
  unit: string;
  stock_quantity?: string | null;
  track_inventory?: boolean;
  image_url?: string | null;
  is_active?: boolean;
}

// ---------------------------------------------------------------------------
// Sales (§7.7)
// ---------------------------------------------------------------------------

export type SaleStatus = "draft" | "completed" | "voided";
export type PaymentStatus = "unpaid" | "partially_paid" | "paid";

export interface SaleItem {
  id?: string;
  product_id?: string | null;
  product_name_snapshot: string;
  sku_snapshot?: string | null;
  quantity: string;
  unit: string;
  unit_price: string;
  discount_amount: string;
  line_total: string;
}

export interface Payment {
  id: string;
  sale_id: string;
  amount: string;
  currency_code: string;
  payment_method: string;
  payment_reference: string | null;
  payment_date: string;
  status: string;
  notes: string | null;
  recorded_by?: string | null;
  recorded_by_name?: string | null;
  created_at?: string;
}

export interface DeliveryStatusHistoryEntry {
  id?: string;
  previous_status: string | null;
  new_status: string;
  notes?: string | null;
  changed_by?: string | null;
  changed_by_name?: string | null;
  created_at: string;
}

export interface Delivery {
  id: string;
  sale_id: string;
  status: string;
  recipient_name: string | null;
  recipient_phone: string | null;
  address_snapshot: string;
  expected_delivery_at: string | null;
  delivered_at: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string;
  updated_by_name?: string | null;
  history?: DeliveryStatusHistoryEntry[];
}

export interface SaleStatusHistoryEntry {
  id?: string;
  previous_status: string | null;
  new_status: string;
  reason?: string | null;
  changed_by_name?: string | null;
  created_at: string;
}

export interface Sale {
  id: string;
  business_id?: string;
  transaction_number: string;
  sale_date: string;
  customer_id: string | null;
  customer?: { id: string; full_name: string; phone_number: string | null } | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  currency_code: string;
  subtotal: string;
  discount_amount: string;
  total_amount: string;
  status: SaleStatus;
  notes: string | null;
  created_by?: string | null;
  created_by_name?: string | null;
  created_at?: string;
  completed_at?: string | null;
  voided_at?: string | null;
  void_reason?: string | null;
  version?: number;
  /** Derived (server-computed when present). */
  amount_paid?: string | null;
  balance?: string | null;
  payment_status?: PaymentStatus | null;
  delivery_status?: string | null;
  /** Embedded detail (GET /sales/{id}). */
  items?: SaleItem[];
  payments?: Payment[];
  delivery?: Delivery | null;
  status_history?: SaleStatusHistoryEntry[];
}

export interface SaleItemInput {
  product_id?: string | null;
  product_name: string;
  quantity: string;
  unit: string;
  unit_price: string;
  discount_amount?: string;
}

export interface CreateSaleInput {
  /** Client-generated UUID idempotency key (PRD §8.3). */
  idempotency_key: string;
  sale_date: string;
  customer_id?: string | null;
  /** Walk-in sales may omit the customer entirely. */
  items: SaleItemInput[];
  order_discount?: string;
  amount_paid?: string;
  payment_method?: string | null;
  payment_reference?: string | null;
  delivery_required?: boolean;
  delivery_address?: string | null;
  delivery_expected_date?: string | null;
  notes?: string | null;
}

export interface CreateSaleResult {
  sale: Sale;
  /** Local record id this result reconciles (offline flow). */
  local_id?: string;
}

export interface RecordPaymentInput {
  idempotency_key: string;
  amount: string;
  payment_method: string;
  payment_reference?: string | null;
  payment_date?: string | null;
  notes?: string | null;
}

export interface VoidSaleInput {
  reason: string;
}

// ---------------------------------------------------------------------------
// Deliveries (§7.9)
// ---------------------------------------------------------------------------

export interface DeliveryStatusInput {
  status: string;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Reports (§7.10) — definitions from PRD §11
// ---------------------------------------------------------------------------

export interface DashboardOverview {
  /** Gross sales for today (business-local). */
  sales_today: string;
  /** Payments received today (business-local). */
  payments_today: string;
  /** Outstanding balance across valid sales. */
  outstanding_total: string;
  /** Count of deliveries not yet delivered/failed/cancelled. */
  pending_deliveries: number;
  /** Sales trend for the requested window. */
  trend: Array<{ date: string; sales: string }>;
  recent_sales: Sale[];
  recent_customers: CustomerSummary[];
  /** Sales with an outstanding balance. */
  pending_payments: Sale[];
  pending_delivery_list: Delivery[];
}

export type ReportPeriod = "daily" | "weekly" | "monthly" | "yearly";

export interface ReportQuery {
  period?: ReportPeriod;
  from?: string;
  to?: string;
  product_id?: string;
  customer_id?: string;
  payment_status?: string;
  delivery_status?: string;
}

export interface SalesReportRow {
  period: string;
  gross_sales: string;
  transaction_count: number;
  payments_received?: string;
}

export interface SalesReport {
  rows: SalesReportRow[];
  totals: {
    gross_sales: string;
    transaction_count: number;
    payments_received: string;
  };
}

export interface PaymentsReportRow {
  period: string;
  payments_received: string;
  payment_count: number;
}

export interface PaymentsReport {
  rows: PaymentsReportRow[];
  totals: { payments_received: string; payment_count: number };
}

export interface OutstandingRow {
  sale_id?: string;
  transaction_number?: string;
  sale_date?: string;
  customer_id: string;
  customer_name: string;
  phone_number?: string | null;
  total_amount: string;
  amount_paid: string;
  balance: string;
  days_outstanding?: number;
}

export interface OutstandingReport {
  rows: OutstandingRow[];
  totals: { outstanding: string; customer_count: number };
}

export interface ProductPerformanceRow {
  product_id: string | null;
  product_name: string;
  quantity_sold: string;
  gross_sales: string;
  rank?: number;
}

export interface TopCustomerRow {
  customer_id: string;
  customer_name: string;
  gross_sales: string;
  transaction_count: number;
  outstanding_balance?: string;
}

export interface DeliveryStats {
  total: number;
  by_status: Record<string, number>;
  delivered_rate?: number;
}

// ---------------------------------------------------------------------------
// Sync (§7.11)
// ---------------------------------------------------------------------------

/** Operation names accepted by POST /sync/push (backend SUPPORTED_OPERATIONS). */
export type SyncOperationType = "sale.create" | "payment.create" | "customer.create" | "product.create";

export interface SyncOperationPayload {
  idempotency_key: string;
  operation_type: SyncOperationType;
  entity_type: string;
  entity_id: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface SyncPushRequest {
  operations: SyncOperationPayload[];
}

/** Per-operation result status returned by POST /sync/push. */
export type SyncResultStatus = "applied" | "duplicate" | "error";

export interface SyncOperationResult {
  idempotency_key: string;
  status: SyncResultStatus;
  operation_type: string;
  entity_type?: string | null;
  /** Server id of the created record (sale, payment, …). */
  entity_id?: string | null;
  error?: { code: string; message: string } | null;
}

export interface SyncPushResponse {
  results: SyncOperationResult[];
  applied?: number;
  duplicates?: number;
  errors?: number;
}

export interface SyncPullResponse {
  cursor: string | null;
  changes?: Record<string, unknown[]>;
}
