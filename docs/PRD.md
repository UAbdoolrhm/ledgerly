# LEDGERLY — COMPLETE PRODUCT & TECHNICAL BLUEPRINT

**Document type:** Product Requirements Document (PRD), UI/UX Specification and Technical Architecture  
**Product name:** Ledgerly (working name; configurable before launch)  
**Product category:** Multi-tenant digital business logbook  
**Platform:** Mobile-first Progressive Web App (PWA), responsive on desktop  
**Initial market:** Small businesses, traders and independent sellers, with Nigerian localization  
**Status:** MVP specification — Revision 2 (16 December 2026)

---

## REVISION 2 — WHAT CHANGED

Revision 2 keeps the original scope and settles decisions Revision 1 left open. Sections that changed are marked **[R2]**.

**Added**
- iPhone and Android installation without an app store: an install guide screen, iOS-specific PWA behaviour and a supported-platform matrix (§4.6 Screen 13, §8.6).
- Protection of offline records: persistent-storage request, local backup export, and no data loss when a session expires while offline (§8.2, §8.4, Journey F).
- Debt reminders and customer statements shared through WhatsApp (Journey G, §10.3).
- Phone number collected at sign-up and stored in E.164 format; phone-code sign-in planned for later (§4.6 Screen 1, §5.7).
- A data and performance budget for low-bandwidth, expensive mobile data (§9.4).
- A glossary of standard terms (§3.3), a standard status vocabulary (§5.9) and a decisions log (§19).

**Decided** (previously optional or vague)
- Refunds are out of the MVP. Mistakes are corrected by voiding; the `refunded` status is removed (§5.2, §6.3 I, §7.8).
- Editing rule: a sale's financial fields are editable only until its first payment; after that the sale is voided and re-recorded (§5.4).
- Transaction numbers are assigned by the server; offline sales show a temporary device reference until synced (§5.6).
- Payments on existing sales may be recorded offline; an overpayment detected at sync becomes an "action required" item (§8.3, §8.4).
- "Download PDF" means a generated PDF file, not only the browser print dialog (§10.1).

**Standardized**
- Rounding: half-up to 2 decimal places for money and 3 for quantities, at line level, identically on client and server (§5.5).
- Dates: sales use the business-local `sale_date`; payments use their own `payment_date` (§5.8).
- Error envelope and error codes (§7.2).
- The word **Records** for the sales history everywhere in the interface (§3.3).

---

## 1. PRODUCT OVERVIEW

### 1.1 Product vision

Ledgerly is a simple, modern digital business logbook that replaces handwritten sales and customer record books. It helps small business owners record transactions, maintain customer records, track payments and deliveries, and understand basic business performance.

The product must be usable by people with little or no experience using accounting or business-management software.

The core experience should be straightforward:

1. Open Ledgerly on a phone.
2. Record a sale.
3. Select or add the customer.
4. Add one or more products and quantities.
5. Record the amount paid.
6. Track any outstanding balance and delivery.
7. Find the record later whenever needed.

Ledgerly is not intended to become a complicated accounting package in its first release. It should begin as a dependable digital logbook and expand gradually into a broader small-business management platform.

### 1.2 Problem statement

Many small businesses maintain records in notebooks. A typical entry may contain:

- Product name
- Customer name
- Quantity purchased
- Unit price and total price
- Customer phone number
- Customer address
- Payment information
- Delivery status
- Transaction date

Paper records are difficult to search, summarize, back up, share and analyze. They can be lost or damaged, and calculating balances or monthly sales manually is inconvenient.

Ledgerly digitizes this workflow while keeping it familiar and easy to use.

### 1.3 Product goals

- Make recording a sale fast and simple.
- Keep customer information and purchase history organized.
- Track full, partial and outstanding payments accurately.
- Track order delivery status.
- Make historical records searchable.
- Provide useful daily, weekly and monthly summaries.
- Work reliably on mobile devices.
- Allow essential record-keeping when offline, with safe synchronization later.
- Support multiple businesses with strict separation of their data.
- Allow business owners to export their records.

### 1.4 Non-goals for the MVP

Do not make these mandatory for the first release:

- Full double-entry accounting.
- Tax filing and automated tax advice.
- Payroll and human-resources management.
- Payment gateway processing or holding customer funds.
- Marketplace functionality.
- Supplier procurement workflows.
- Complex warehouse management.
- AI chatbot or AI-generated business advice.
- Subscription billing and complex SaaS plans.
- **[R2]** Native App Store / Play Store apps. The PWA is installed from the browser (§8.6).
- **[R2]** Refunds. Corrections use void workflows in the MVP (§5.4).
- **[R2]** Expense recording and profit reporting (planned for the first release after the MVP).
- **[R2]** Sign-in by SMS or WhatsApp one-time code (planned; each code has a per-message cost).

These can be considered after the core product is validated.

---

## 2. TARGET USERS AND USE CASES

### 2.1 Initial target users

- Textile and fabric sellers
- Clothing and fashion retailers
- Provision and grocery stores
- Wholesalers and distributors
- Small shops and independent traders
- Fashion designers and tailors
- Other small businesses that record customer orders and sales

The system must not assume every business sells products measured in pieces. It must support different units, including yards, metres, kilograms, litres, bags, cartons, dozens and custom units.

### 2.2 User roles

The data model should support multiple users in a business, even if the initial launch mainly targets owner-operated businesses.

- **Owner:** Full control of the business, members, settings and records.
- **Admin:** Can manage business records and operational settings, subject to owner-only restrictions.
- **Staff:** Can perform permitted daily operations such as recording sales and updating deliveries.
- **Viewer:** Read-only access to permitted business records.

Authorization must be enforced by the backend, not merely by hiding frontend controls.

### 2.3 Main user journeys

#### Journey A: First-time setup

1. User opens Ledgerly.
2. User creates an account or signs in.
3. User creates a business profile.
4. User selects a business type and currency.
5. User sees a short onboarding guide.
6. **[R2]** User is offered the install guide (Screen 13) for their device. Installing is recommended but never required.
7. User lands on the dashboard.
8. User can immediately record a sale without first configuring inventory.

#### Journey B: Record a sale to a new customer

1. User selects **New Sale**.
2. User searches for an existing customer or selects **Add Customer**.
3. User enters customer details if needed.
4. User adds one or more sale items.
5. The system calculates line totals and subtotal.
6. User enters any discount and amount received.
7. The system calculates the outstanding balance.
8. User selects a payment method.
9. User chooses whether delivery is required.
10. User reviews and saves the transaction.
11. The system displays a success state and transaction reference.
12. User can view or share a receipt.

#### Journey C: Record another payment

1. User opens a sale with an outstanding balance.
2. User selects **Record Payment**.
3. User enters the new payment amount, date, method and optional reference.
4. The system validates that the payment does not exceed the remaining amount, unless an explicit overpayment workflow is supported.
5. The payment is added as a separate immutable payment record.
6. The outstanding balance and payment status are recalculated.
7. The payment history is updated.

#### Journey D: Update a delivery

1. User opens the delivery list.
2. User selects an order.
3. User changes the status, for example from Pending to Dispatched or Delivered.
4. The system records who made the change and when.
5. The order and delivery views show the updated status.

#### Journey E: Find an old transaction

1. User opens Records.
2. User searches by transaction number, customer name, phone number or product name.
3. User optionally filters by date, payment status or delivery status.
4. User opens the transaction and views its items, payments and delivery history.

#### Journey F: Work offline

1. User has previously signed in and downloaded the required application data.
2. Internet becomes unavailable.
3. User records a sale.
4. The sale is stored locally and marked **Pending sync**.
5. When connectivity returns, the app attempts synchronization.
6. The server validates and stores the transaction.
7. The client marks it synchronized only after server confirmation.
8. If synchronization fails, the record remains safely stored locally and the user sees an understandable error.
9. **[R2]** If the user's session has expired by the time connectivity returns, the app asks them to sign in again. Queued records stay on the device through the new sign-in and sync afterwards. A session expiry never discards queued records.

#### Journey G: Remind a customer about a balance [R2]

1. User opens a customer with an outstanding balance, or the outstanding balances list.
2. User selects **Send reminder** or **Share statement**.
3. The app prepares a short message (business name, amount owed, optional list of unpaid sales) or a statement PDF.
4. The app opens WhatsApp or the device share sheet with the message ready. The user sends it themselves.
5. The app records that a reminder was prepared (date and user) on the customer's history. It never sends messages automatically.

#### Journey H: Install Ledgerly on a phone [R2]

1. User opens the Ledgerly link in their phone's browser.
2. On Android Chrome, the app shows an **Install app** button that triggers the browser's install prompt.
3. On iPhone/iPad Safari, the app shows the steps: tap **Share**, then **Add to Home Screen**, then **Add**.
4. User opens Ledgerly from the home-screen icon. It runs full-screen like a native app.
5. On iPhone, the installed app does not share Safari's sign-in, so the user signs in once inside the installed app.

---

## 3. PRODUCT SCOPE AND INFORMATION ARCHITECTURE

### 3.1 Main navigation

#### Mobile navigation

Use a bottom navigation bar with five destinations:

1. Home
2. Records
3. Add Sale (visually prominent primary action)
4. Customers
5. More

The More section contains:

- Products
- Deliveries
- Reports
- Settings
- Help and support

#### Desktop navigation

Use a collapsible left sidebar with the same destinations. The main content should use the available width without becoming excessively stretched.

### 3.2 Application modules

1. Authentication and account management
2. Business onboarding and profile
3. Dashboard
4. Sales and transaction records
5. Customers
6. Products and categories
7. Payments and outstanding balances
8. Deliveries
9. Reports and exports
10. Settings
11. Offline storage and synchronization
12. Audit history
13. Notifications
14. **[R2]** Installation guide and device storage status

### 3.3 Standard terminology [R2]

Use these words consistently in the interface, documentation and code comments.

| Term | Meaning | Do not use in the interface |
|---|---|---|
| **Sale** | One customer transaction with one or more items | Order, invoice (except where a receipt is meant) |
| **Records** | The screen listing all sales (sales history) | Transactions, Sales history, Logbook |
| **Transaction number** | The server-assigned reference, e.g. `TXN-20261216-0007` | Invoice number |
| **Device reference** | Temporary reference shown for a sale not yet synced, e.g. `Device-7F3A` | — |
| **Payment** | Money received against a sale; append-only | Deposit, instalment (may appear in help text only) |
| **Balance** | Amount still owed on a sale or by a customer | Debt (allowed in reports labelled "Debts") |
| **Void** | Cancel a sale or payment with a reason; the record is kept | Delete |
| **Archive** | Hide a customer or product from active lists; history is kept | Delete |
| **Saved on this device** | Stored locally, not yet confirmed by the server | Saved, Backed up |
| **Backed up** | Confirmed stored on the server | Synced (allowed in technical screens) |

---

## 4. UI/UX DESIGN SYSTEM

### 4.1 Overall visual direction

The design should feel like a premium, modern fintech/SaaS application: clean, confident, approachable and highly usable.

Do not use a generic admin-dashboard template. Design the experience around the daily workflow of a small business owner.

The interface should be visually polished without being crowded or overly decorative.

### 4.2 Brand direction

Working name: **Ledgerly**

Suggested positioning line:

**Your business. Your records. All in one place.**

The product name must be easy to replace throughout the application before public launch. Do not hard-code branding in many unrelated components.

### 4.3 Color palette

Use the following initial palette:

| Token | Color | Usage |
|---|---|---|
| Primary navy | `#101C2C` | Brand, dark text, selected dark surfaces |
| Primary green | `#168568` | Main actions and highlights |
| Background | `#F4F6F8` | Main light background |
| Surface | `#FFFFFF` | Cards, dialogs and forms |
| Main text | `#182230` | Primary text |
| Secondary text | `#667085` | Supporting text |
| Success | `#16A36A` | Paid, delivered and successful states |
| Warning | `#E9A23B` | Pending and partially paid states |
| Error | `#DC5555` | Failed actions and validation errors |
| Information | `#4388D6` | Informational states |

Use semantic design tokens so colors can be changed centrally. Provide a coherent dark theme as well as the light theme.

### 4.4 Typography

Use Inter or Geist.

- Clear hierarchy between page titles, section titles, body text and metadata.
- Use tabular numerals for financial amounts where possible.
- Avoid tiny text for important financial information.
- Use consistent font weights and line heights.

### 4.5 Components and styling

- Card radius: approximately 14–18px.
- Consistent spacing based on a 4px grid.
- Subtle borders and restrained shadows.
- Lucide icons.
- Touch targets ideally at least 44px.
- Clear focus, hover, pressed, disabled and loading states.
- Responsive tables that become readable cards or horizontally manageable lists on mobile.
- Accessible contrast and keyboard navigation.
- Smooth, restrained transitions; avoid excessive animation.
- Consistent empty, loading, success and error states.
- Confirmation dialogs for destructive or financially significant actions.

### 4.6 Required screens

#### Screen 1: Welcome and authentication

Provide:

- Welcome screen
- Sign-up form
- Login form
- Forgot-password flow
- Password reset flow
- Session-expired state

Keep forms short and mobile-friendly. Do not ask for unnecessary business details during account creation.

**[R2]** Sign-up collects full name, email, password and an optional phone number. The phone number is stored in E.164 format (§5.7) so phone-code sign-in can be added later without asking users again. Email remains the MVP sign-in and password-reset identifier.

#### Screen 2: Business onboarding

Collect:

- Business name (required)
- Business type (required or selectable as Other)
- Owner's display name
- Phone number (optional if not needed for account verification)
- Business email (optional)
- Address (optional)
- Currency (default NGN)
- Time zone (default based on business location, with explicit selection/editing)

Allow optional details to be completed later.

#### Screen 3: Dashboard

Display:

**Summary cards**
- Sales today
- Payments received today
- Outstanding customer balances
- Pending deliveries

**Additional sections**
- Sales trend with 7-day and 30-day filters
- Recent transactions
- Recent customers
- Pending payments
- Pending deliveries
- Quick action to record a sale

Dashboard figures must use clearly defined date ranges and business-local dates. Do not treat total sales as equivalent to cash received.

#### Screen 4: New Sale

This is the most important screen. It must be optimized for speed, clarity and minimal typing.

Fields:

| Field | Requirement |
|---|---|
| Transaction date | Defaults to current business-local date; editable |
| Customer | Search existing or create new; optional for walk-in |
| Customer phone | Populate from selected customer; editable only through customer workflow or explicit override. Normalized to E.164 (§5.7) |
| Customer address | Populate from customer; allow order-specific delivery address |
| Sale items | One or more items |
| Product | Existing product or custom item |
| Quantity | Required, greater than zero |
| Unit | Product default or selectable unit |
| Unit price | Required, non-negative |
| Line discount | Optional |
| Subtotal | Calculated |
| Overall discount | Optional |
| Total | Calculated |
| Amount paid | Defaults to zero |
| Payment method | Required when amount paid is greater than zero |
| Payment reference | Optional |
| Delivery required | Yes/No |
| Delivery address | Required when delivery is required |
| Expected delivery date | Optional |
| Notes | Optional |

Support multiple products in one transaction.

Example: A textile seller may sell five yards of one fabric and three yards of another in the same order.

Calculations:

`line_subtotal = quantity × unit_price`

`subtotal = sum(line_subtotal - line_discount)`

`total = max(0, subtotal - order_discount)`

`balance = total - valid_payments_received`

Use decimal arithmetic and PostgreSQL NUMERIC fields. Never use binary floating-point for money.

Validation:
- Quantity must be greater than zero.
- Unit price and discounts must be non-negative.
- Discounts must not make the total negative.
- Payments cannot exceed the amount due (**[R2]** no overpayment or refund workflow in the MVP).
- A payment method is required for a positive payment.
- Delivery address is required when delivery is requested.
- Prevent accidental duplicate submissions.
- Display a review step or clear total before final save.

**[R2]** After saving, the success state shows the transaction number when online. When offline it shows the device reference and the label **Saved on this device**, and later shows the transaction number once the server confirms the sale (§5.6).

#### Screen 5: Records

Display:
- Transaction number
- Date
- Customer
- Total
- Amount paid
- Balance
- Payment status
- Delivery status

Provide:
- Search
- Date filters
- Payment-status filters
- Delivery-status filters
- Sorting
- Pagination or cursor-based loading
- Transaction detail page
- Export capability

#### Screen 6: Transaction details

Display:
- Transaction reference
- Date and creator
- Customer details
- Itemized products and quantities
- Unit prices and discounts
- Subtotal and total
- Payment history
- Outstanding balance
- Delivery details and history
- Notes
- Audit history where authorized

Actions:
- Record payment
- Update delivery
- Share/download receipt
- Print receipt
- Edit permitted details (**[R2]** see §5.4 for exactly which fields)
- Cancel/void transaction with reason and audit trail, subject to permissions

Do not silently delete financial records.

#### Screen 7: Customers

Customer list:
- Name
- Phone
- Total purchases
- Outstanding balance
- Most recent purchase

Customer profile:
- Name
- Phone number
- Address
- Date added
- Total purchases
- Total amount paid
- Outstanding balance
- Purchase history
- Delivery history
- Notes

Actions:
- Add customer
- Edit customer
- Search by name or phone
- Call customer
- Open WhatsApp using a properly formatted phone number
- View transaction history
- Archive customer
- **[R2]** Send balance reminder through WhatsApp or the share sheet (Journey G)
- **[R2]** Share or download a customer statement: every sale and payment in a chosen date range, with opening and closing balance

Do not expose customer information to another business.

#### Screen 8: Products

Product fields:
- Name
- Category
- Description
- SKU (optional)
- Selling price
- Cost price (optional)
- Unit of measurement
- Stock quantity (optional)
- Image (optional)
- Active/inactive status

Units should support:
- Piece
- Yard
- Metre
- Kilogram
- Bag
- Carton
- Litre
- Dozen
- Custom unit

Allow businesses to record custom items in a sale without first creating a product.

Inventory tracking is optional in the MVP. Do not force businesses to configure stock.

#### Screen 9: Payments and outstanding balances

Provide:
- Outstanding balances list
- Customer-level balance
- Sale-level balance
- Payment history
- Record-payment form
- Payment method and reference
- Date filters
- Status indicators

Payment statuses:
- Unpaid
- Partially paid
- Paid

**[R2]** There is no Refunded status in the MVP (§5.2). A voided sale shows the sale status **Voided** instead of a payment status.

A sale may have multiple payments. Each payment must be stored as a separate record. Never overwrite previous payment entries.

#### Screen 10: Deliveries

Delivery statuses:
1. Not required
2. Pending
3. Preparing
4. Dispatched
5. Delivered
6. Failed
7. Cancelled

Display:
- Customer
- Order reference
- Delivery address
- Phone number
- Status
- Expected date
- Actual delivered date
- Notes

Allow status updates and record who made each update and when.

#### Screen 11: Reports

MVP reports:
- Daily sales
- Weekly sales
- Monthly sales
- Yearly sales
- Payments received
- Outstanding balances
- Best-selling products
- Top customers by purchase value
- Delivery statistics

Filters:
- Date range
- Product
- Customer
- Payment status
- Delivery status

Export:
- CSV
- PDF (**[R2]** a generated PDF file, §10.1)

Every report must define what it measures. Sales value, payment receipts, refunds and outstanding balances must not be mixed into one ambiguous figure.

#### Screen 12: Settings

Include:
- Business profile
- Business logo
- Currency and number formatting
- Time zone
- Receipt preferences
- User profile
- Password and session settings
- Theme preference
- Notification preference
- Data export
- Account deletion
- Business member management (when enabled)
- Help and support
- Privacy policy
- Terms of service
- Logout
- **[R2]** Install app (opens Screen 13)
- **[R2]** Device storage: whether persistent storage was granted, records saved on this device, last backup time, and **Export unsynced records** (§8.2)

#### Screen 13: Install guide [R2]

Detect the platform and show only the relevant instructions:

- **Android / desktop Chromium:** an **Install app** button using the browser's install prompt (`beforeinstallprompt`).
- **iPhone / iPad (Safari):** illustrated steps: **Share** → **Add to Home Screen** → **Add**. Note that the user signs in once more inside the installed app.
- **iPhone in another browser** (Chrome, WhatsApp in-app browser): explain how to open the link in Safari, or in a browser that supports Add to Home Screen on the user's iOS version.
- **Already installed** (running in standalone mode): hide the guide.

Show the guide after onboarding and from Settings. Do not show it repeatedly once dismissed; offer it again only from Settings or after an offline-data warning.

---

## 5. BUSINESS RULES AND FINANCIAL LOGIC

### 5.1 Sales and payments

- A sale contains one or more sale items.
- A sale may have no customer for a walk-in transaction.
- A sale can have zero, one or many payment records.
- A sale's payment status is derived from its total and valid (`recorded`) payments.
- A sale's balance must never be negative unless a separately designed credit/overpayment feature explicitly supports it.
- A sale total is calculated from immutable item-price snapshots and discounts.
- Editing a product's current price must not change historical sale totals.
- Financial changes must be auditable.
- Use database transactions to create a sale and its associated items and initial payment atomically.

### 5.2 Payment status calculation

For a normal sale:

- Unpaid: valid net payments = 0 and amount due > 0.
- Partially paid: valid net payments > 0 and valid net payments < amount due.
- Paid: valid net payments = amount due.

**[R2]** Refunds are not part of the MVP. "Valid net payments" means the sum of payments with status `recorded`; voided payments are excluded. A voided sale has no payment status. Never change a payment record from paid to deleted.

If refunds are added later, they must be separate negative ledger entries that reduce net payments, never edits to existing payments.

### 5.3 Delivery rules

- Delivery is independent of payment status.
- A fully paid sale can still be pending delivery.
- A delivered sale can still have an outstanding balance if the business permits it.
- Delivery changes must be recorded in history.
- Delivery details should preserve the address used for that particular order, even if the customer's profile address changes later.

### 5.4 Editing and cancellation

- Do not hard-delete completed financial transactions.
- Use void/cancel workflows with a reason and audit event.
- Restrict editing of financial fields after payment has been received. **[R2]** If an adjustment is necessary, void and re-record the sale (rule below).
- Preserve historical item descriptions and prices.
- Soft deletion or archival should be used for customers and products referenced by historical records.

**[R2] Editing rule:**

| Field | Before any payment | After the first payment |
|---|---|---|
| Notes | Editable | Editable |
| Customer | Editable | Locked |
| Order discount | Editable | Locked |
| Items, quantities, prices | Locked once saved | Locked |
| Delivery details | Editable through the delivery workflow | Editable through the delivery workflow |

To change items or prices, or anything locked after payment, void the sale with a reason (which also voids its payments) and record a new sale. Every edit and void creates an audit event.

### 5.5 Rounding [R2]

- Money: 2 decimal places, rounding half-up. Quantities: 3 decimal places, rounding half-up.
- Round each line total (`quantity × unit_price − line_discount`) to 2 places, then sum the rounded lines.
- The client (decimal.js) and server (Python `Decimal`, `ROUND_HALF_UP`) must use the same rule; the server's result is authoritative.
- Never use binary floating point for money in either place.

### 5.6 Transaction numbers [R2]

- The server assigns the transaction number when it stores the sale: `TXN-YYYYMMDD-####`, a per-business, per-day sequence based on the business-local sale date.
- An offline sale is identified by its client-generated UUID. Until synced, the interface shows a device reference derived from that UUID (e.g. `Device-7F3A`) and the label **Saved on this device**.
- After sync, the device reference is replaced by the transaction number everywhere. Receipts shared before sync show the device reference and state that the sale is not yet backed up.

### 5.7 Phone numbers [R2]

- Store phone numbers in E.164 format (`+2348012345678`).
- Input in Nigerian local format (`08012345678`, `8012345678`) is converted using +234 by default. The default country follows the business's country setting.
- International numbers entered with `+` and a country code are accepted.
- Display numbers in a readable local format. WhatsApp links use the E.164 digits without `+` (`https://wa.me/2348012345678`).
- Phone numbers are not unique per customer (§6.3 D).

### 5.8 Dates [R2]

- A sale belongs to its `sale_date`: a business-local calendar date chosen when recording (default: today in the business's time zone).
- A payment belongs to its own `payment_date` (stored UTC, reported in the business's time zone). A sale on Monday paid on Friday counts in Monday's sales and Friday's payments.
- Day, week and month boundaries in reports use the business's time zone. Weeks start on Monday.
- Event timestamps (`created_at`, status changes) are server time in UTC; client clocks are never authoritative.

### 5.9 Standard status vocabulary [R2]

One list, shared by the database, API, frontend types and labels. Define it once per side and test that the two match.

| Kind | Values (API) | Labels |
|---|---|---|
| Sale status | `draft`, `completed`, `voided` | Draft, Completed, Voided |
| Payment status (derived per sale) | `unpaid`, `partially_paid`, `paid` | Unpaid, Partially paid, Paid |
| Payment record status | `recorded`, `voided` | Recorded, Voided |
| Delivery status | `not_required`, `pending`, `preparing`, `dispatched`, `delivered`, `failed`, `cancelled` | as §4.6 Screen 10 |
| Sync status (client) | `pending`, `syncing`, `synced`, `failed`, `conflict` | Saved on this device, Backing up…, Backed up, Couldn't back up, Action required |

---

## 6. DATABASE ARCHITECTURE

### 6.1 Database principles

Use PostgreSQL, SQLAlchemy 2.0 and Alembic.

- UUID primary keys.
- Foreign-key relationships.
- NUMERIC/DECIMAL for monetary values.
- UTC timestamps for stored event times.
- Business-local date presentation.
- Explicit deletion policies.
- Indexes for common filters and joins.
- Tenant isolation using `business_id`.
- Database constraints for important invariants.
- Migrations for every schema change.

Every tenant-owned table must be scoped to a business directly or through a rigorously enforced parent relationship. Backend queries must always enforce tenant access.

### 6.2 Entity relationship overview

```mermaid
erDiagram
    USERS ||--o{ BUSINESS_MEMBERSHIPS : has
    BUSINESSES ||--o{ BUSINESS_MEMBERSHIPS : contains
    BUSINESSES ||--o{ CUSTOMERS : owns
    BUSINESSES ||--o{ PRODUCTS : owns
    BUSINESSES ||--o{ PRODUCT_CATEGORIES : owns
    BUSINESSES ||--o{ SALES : owns
    CUSTOMERS o|--o{ SALES : places
    SALES ||--|{ SALE_ITEMS : contains
    PRODUCTS o|--o{ SALE_ITEMS : referenced_by
    SALES ||--o{ PAYMENTS : receives
    SALES ||--o| DELIVERIES : may_have
    SALES ||--o{ SALE_STATUS_HISTORY : tracks
    DELIVERIES ||--o{ DELIVERY_STATUS_HISTORY : tracks
    BUSINESSES ||--o{ INVENTORY_MOVEMENTS : records
    PRODUCTS ||--o{ INVENTORY_MOVEMENTS : affects
    BUSINESSES ||--o{ BUSINESS_SETTINGS : configures
    USERS ||--o{ AUDIT_LOGS : performs
    BUSINESSES ||--o{ AUDIT_LOGS : scopes
    USERS ||--o{ SYNC_OPERATIONS : submits
    BUSINESSES ||--o{ SYNC_OPERATIONS : scopes
```

### 6.3 Table specifications

The following are logical schema requirements. The implementation agent should translate them into SQLAlchemy models, constraints and Alembic migrations.

#### A. `users`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| full_name | VARCHAR(160) | Required |
| email | VARCHAR(255) | Nullable; unique when present, normalized |
| phone_number | VARCHAR(32) | Nullable; normalized |
| password_hash | TEXT | Required for password-based accounts |
| is_active | BOOLEAN | Default true |
| email_verified_at | TIMESTAMPTZ | Nullable |
| phone_verified_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |
| deleted_at | TIMESTAMPTZ | Nullable |

Use a safe account-identity strategy. Do not allow ambiguous duplicate accounts. Authentication identifiers must be verified where verification is offered.

#### B. `businesses`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(180) | Required |
| slug | VARCHAR(200) | Optional; unique if used |
| business_type | VARCHAR(100) | Required |
| owner_user_id | UUID | FK users.id |
| phone_number | VARCHAR(32) | Nullable |
| email | VARCHAR(255) | Nullable |
| address | TEXT | Nullable |
| logo_url | TEXT | Nullable |
| currency_code | CHAR(3) | Default NGN |
| timezone | VARCHAR(64) | Required |
| is_active | BOOLEAN | Default true |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |

#### C. `business_memberships`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| user_id | UUID | FK users.id |
| role | VARCHAR(20) | owner/admin/staff/viewer |
| status | VARCHAR(20) | invited/active/suspended |
| invited_by | UUID | Nullable FK users.id |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |

Unique constraint: `(business_id, user_id)`.

#### D. `customers`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| full_name | VARCHAR(180) | Required |
| phone_number | VARCHAR(32) | Nullable |
| email | VARCHAR(255) | Nullable |
| address | TEXT | Nullable |
| notes | TEXT | Nullable |
| created_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |
| archived_at | TIMESTAMPTZ | Nullable |

**[R2]** Record each prepared balance reminder as an audit event (`customer.reminder_prepared`) rather than a new table.

Index by `(business_id, full_name)` and `(business_id, phone_number)`. Do not require phone uniqueness by default; families or shared numbers may exist. If duplicate warnings are implemented, make them advisory.

#### E. `product_categories`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| name | VARCHAR(120) | Required |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |

Unique constraint: `(business_id, normalized_name)` or an equivalent case-insensitive uniqueness strategy.

#### F. `products`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| category_id | UUID | Nullable FK product_categories.id |
| name | VARCHAR(180) | Required |
| description | TEXT | Nullable |
| sku | VARCHAR(100) | Nullable |
| selling_price | NUMERIC(14,2) | Required, >= 0 |
| cost_price | NUMERIC(14,2) | Nullable, >= 0 |
| unit | VARCHAR(40) | Required |
| stock_quantity | NUMERIC(14,3) | Nullable |
| track_inventory | BOOLEAN | Default false |
| image_url | TEXT | Nullable |
| is_active | BOOLEAN | Default true |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |
| archived_at | TIMESTAMPTZ | Nullable |

Unique SKU per business when a SKU is supplied. Product stock must not be changed directly without an inventory movement when inventory tracking is enabled.

#### G. `sales`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| customer_id | UUID | Nullable FK customers.id |
| transaction_number | VARCHAR(50) | Required |
| sale_date | DATE | Required |
| currency_code | CHAR(3) | Required snapshot |
| subtotal | NUMERIC(14,2) | Required, >= 0 |
| discount_amount | NUMERIC(14,2) | Default 0, >= 0 |
| total_amount | NUMERIC(14,2) | Required, >= 0 |
| status | VARCHAR(20) | draft/completed/voided |
| notes | TEXT | Nullable |
| created_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |
| completed_at | TIMESTAMPTZ | Nullable |
| voided_at | TIMESTAMPTZ | Nullable |
| void_reason | TEXT | Nullable |
| version | INTEGER | Default 1 |

Unique constraint: `(business_id, transaction_number)`. Add indexes for `(business_id, sale_date)`, `(business_id, customer_id)` and status filters.

Do not store a mutable balance as the authoritative source. Calculate it from the sale total and valid payment ledger entries (**[R2]** `recorded` payments), or maintain a cached aggregate that is transactionally reconciled against the ledger.

#### H. `sale_items`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| sale_id | UUID | FK sales.id |
| product_id | UUID | Nullable FK products.id |
| product_name_snapshot | VARCHAR(180) | Required |
| sku_snapshot | VARCHAR(100) | Nullable |
| quantity | NUMERIC(14,3) | Required, > 0 |
| unit | VARCHAR(40) | Required |
| unit_price | NUMERIC(14,2) | Required, >= 0 |
| discount_amount | NUMERIC(14,2) | Default 0, >= 0 |
| line_total | NUMERIC(14,2) | Required, >= 0 |
| created_at | TIMESTAMPTZ | Required |

Store snapshots so historical sales remain accurate when product details change.

#### I. `payments`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| sale_id | UUID | FK sales.id |
| amount | NUMERIC(14,2) | Required, > 0 |
| currency_code | CHAR(3) | Required |
| payment_method | VARCHAR(40) | Required |
| payment_reference | VARCHAR(150) | Nullable |
| payment_date | TIMESTAMPTZ | Required |
| status | VARCHAR(20) | **[R2]** `recorded` or `voided` (refunds are out of the MVP) |
| notes | TEXT | Nullable |
| recorded_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |

Payments should be append-only in normal operation. **[R2]** Corrections use explicit void records with reasons and audit events. Net paid = sum of `recorded` payments.

#### J. `deliveries`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| sale_id | UUID | FK sales.id, unique if one delivery per sale |
| status | VARCHAR(30) | Required |
| recipient_name | VARCHAR(180) | Nullable |
| recipient_phone | VARCHAR(32) | Nullable |
| address_snapshot | TEXT | Required |
| expected_delivery_at | TIMESTAMPTZ | Nullable |
| delivered_at | TIMESTAMPTZ | Nullable |
| notes | TEXT | Nullable |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |

If split deliveries become necessary later, revise the one-delivery-per-sale constraint and support multiple delivery records per sale.

#### K. `sale_status_history`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| sale_id | UUID | FK sales.id |
| previous_status | VARCHAR(30) | Nullable |
| new_status | VARCHAR(30) | Required |
| reason | TEXT | Nullable |
| changed_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |

#### L. `delivery_status_history`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| delivery_id | UUID | FK deliveries.id |
| previous_status | VARCHAR(30) | Nullable |
| new_status | VARCHAR(30) | Required |
| notes | TEXT | Nullable |
| changed_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |

#### M. `inventory_movements` (optional inventory module)

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| product_id | UUID | FK products.id |
| movement_type | VARCHAR(30) | opening/purchase/sale/adjustment/return |
| quantity_delta | NUMERIC(14,3) | Required, non-zero |
| reference_type | VARCHAR(40) | Nullable |
| reference_id | UUID | Nullable |
| notes | TEXT | Nullable |
| created_by | UUID | FK users.id |
| created_at | TIMESTAMPTZ | Required |

Only activate inventory behavior for products with `track_inventory=true`. Define how sale completion, cancellation and returns affect stock. Never silently modify stock without recording a movement.

#### N. `business_settings`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id, unique |
| receipt_footer | TEXT | Nullable |
| receipt_show_logo | BOOLEAN | Default true |
| default_payment_method | VARCHAR(40) | Nullable |
| low_stock_alert_enabled | BOOLEAN | Default false |
| notification_preferences | JSONB | Default empty object |
| created_at | TIMESTAMPTZ | Required |
| updated_at | TIMESTAMPTZ | Required |

#### O. `notifications`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| user_id | UUID | FK users.id |
| notification_type | VARCHAR(60) | Required |
| title | VARCHAR(180) | Required |
| body | TEXT | Required |
| payload | JSONB | Optional |
| read_at | TIMESTAMPTZ | Nullable |
| created_at | TIMESTAMPTZ | Required |

#### P. `audit_logs`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| actor_user_id | UUID | Nullable FK users.id |
| action | VARCHAR(100) | Required |
| entity_type | VARCHAR(80) | Required |
| entity_id | UUID | Required |
| before_data | JSONB | Optional, sanitized |
| after_data | JSONB | Optional, sanitized |
| reason | TEXT | Nullable |
| ip_address | INET | Optional, subject to privacy policy |
| created_at | TIMESTAMPTZ | Required |

Do not store passwords, authentication tokens or unnecessary sensitive information in audit logs.

#### Q. `sync_operations`

| Column | Type | Rules |
|---|---|---|
| id | UUID | Primary key |
| business_id | UUID | FK businesses.id |
| user_id | UUID | FK users.id |
| idempotency_key | UUID or VARCHAR(100) | Required |
| operation_type | VARCHAR(50) | Required |
| entity_type | VARCHAR(50) | Required |
| entity_id | UUID | Required |
| request_hash | VARCHAR(128) | Required |
| result_status | VARCHAR(30) | Required |
| result_payload | JSONB | Optional |
| created_at | TIMESTAMPTZ | Required |

Unique constraint on the appropriate idempotency scope, such as `(business_id, idempotency_key)`. Repeated requests with the same key and same payload must return the original result rather than create duplicate records. Reuse of a key with a different payload must be rejected.

### 6.4 Database integrity and tenancy

- Every business-owned record must be checked against the authenticated user's active business membership.
- Never trust a client-supplied business ID without authorization.
- Use composite constraints or repository/service checks to ensure related records belong to the same business.
- Consider PostgreSQL Row-Level Security as defense in depth, but do not treat it as a substitute for application authorization.
- Index `business_id` on tenant-owned tables.
- Use appropriate `ON DELETE RESTRICT`, `SET NULL` or soft-delete behavior; do not cascade-delete historical financial records.
- Add tests that attempt cross-business access for every major resource type.

---

## 7. BACKEND ARCHITECTURE AND API SPECIFICATION

### 7.1 Backend stack

- Python
- FastAPI
- SQLAlchemy 2.0
- Pydantic
- PostgreSQL
- Alembic
- A secure password hashing library using Argon2id or equivalent
- Automated API and service tests

Use a layered structure:

- API routes: HTTP concerns and request/response handling.
- Schemas: validation and serialization.
- Services: business logic and transaction orchestration.
- Repositories: database access.
- Models: SQLAlchemy persistence models.
- Core: configuration, security and shared dependencies.

Do not put complex business logic directly in route handlers.

### 7.2 API conventions

Base path: `/api/v1`

- JSON request and response bodies.
- Consistent error response format.
- Pagination for list endpoints.
- Filtering and sorting with allowlisted fields.
- Request validation.
- Authentication and authorization dependencies.
- Idempotency support for create/payment/sync operations.
- OpenAPI documentation.
- Avoid leaking internal stack traces or database details.

**[R2] Error envelope.** Every error response uses:

```json
{ "error": { "code": "payment_exceeds_balance", "message": "Plain-language explanation.", "details": {} } }
```

- `code` is a stable snake_case identifier the frontend can switch on; `message` is safe to show users; `details` is optional (e.g. field errors for 422).
- Keep a single documented list of error codes in `docs/API.md`, and map each code the frontend handles to a plain-language message.
- Status codes: 400 bad request, 401 not signed in / session expired, 403 not permitted, 404 not found (also used for another business's records), 409 conflict, 422 validation, 429 rate limited.

### 7.3 Authentication endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register` | Register account |
| POST | `/auth/login` | Login |
| POST | `/auth/refresh` | Refresh session, if token strategy requires it |
| POST | `/auth/logout` | End session |
| POST | `/auth/forgot-password` | Request reset |
| POST | `/auth/reset-password` | Complete reset |
| GET | `/auth/me` | Current user |

Prefer secure HTTP-only, Secure, SameSite cookies for browser sessions where appropriate. Protect state-changing cookie-authenticated requests against CSRF. Do not store long-lived bearer tokens in localStorage.

### 7.4 Business endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/businesses` | Create business |
| GET | `/businesses` | List businesses accessible to user |
| GET | `/businesses/current` | Get active business |
| PATCH | `/businesses/current` | Update active business |
| GET | `/businesses/current/settings` | Get settings |
| PATCH | `/businesses/current/settings` | Update settings |
| GET | `/businesses/current/members` | List members |
| POST | `/businesses/current/invitations` | Invite member, when enabled |

Business switching must verify membership and update the active context safely.

### 7.5 Customer endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/customers` | List/search customers |
| POST | `/customers` | Create customer |
| GET | `/customers/{id}` | Customer details |
| PATCH | `/customers/{id}` | Update customer |
| DELETE | `/customers/{id}` | Archive customer |
| GET | `/customers/{id}/sales` | Customer purchase history |
| GET | `/customers/{id}/summary` | Customer totals and balance |
| GET | `/customers/{id}/statement` | **[R2]** Sales and payments in a date range with opening/closing balance (JSON or PDF) |

### 7.6 Product endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/products` | List/search products |
| POST | `/products` | Create product |
| GET | `/products/{id}` | Product details |
| PATCH | `/products/{id}` | Update product |
| DELETE | `/products/{id}` | Archive product |
| GET | `/product-categories` | List categories |
| POST | `/product-categories` | Create category |
| PATCH | `/product-categories/{id}` | Update category |

### 7.7 Sales endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/sales` | List/filter sales |
| POST | `/sales` | Create sale |
| GET | `/sales/{id}` | Sale details |
| PATCH | `/sales/{id}` | Update permitted fields |
| POST | `/sales/{id}/complete` | Complete a draft sale, if drafts are supported |
| POST | `/sales/{id}/void` | Void with reason and authorization |
| GET | `/sales/{id}/receipt` | Generate/return receipt representation |

Create-sale operation must atomically create the sale, its sale items, and any initial payment. Use an idempotency key to prevent duplicate submissions.

### 7.8 Payment endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/sales/{id}/payments` | List payments |
| POST | `/sales/{id}/payments` | Record payment |
| POST | `/payments/{id}/void` | Void payment with reason and permission |
| GET | `/payments` | Business payment list/filter |

Every payment operation must lock or safely serialize relevant financial updates to prevent concurrent overpayment. Use a database transaction and idempotency.

**[R2]** No refund endpoint in the MVP (§5.2).

### 7.9 Delivery endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/deliveries` | List/filter deliveries |
| GET | `/deliveries/{id}` | Delivery details |
| PATCH | `/deliveries/{id}` | Update permitted delivery details |
| POST | `/deliveries/{id}/status` | Change status and create history |

### 7.10 Reports endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/reports/overview` | Dashboard metrics |
| GET | `/reports/sales` | Sales report |
| GET | `/reports/payments` | Payments received report |
| GET | `/reports/debts` | Outstanding balance report |
| GET | `/reports/products` | Product performance |
| GET | `/reports/customers` | Customer performance |
| GET | `/reports/deliveries` | Delivery statistics |
| GET | `/reports/export` | Export a selected report |

### 7.11 Synchronization endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/sync/push` | Submit queued offline operations |
| GET | `/sync/pull` | Retrieve changes since cursor |
| GET | `/sync/status` | Get pending/sync status if needed |

Define a documented sync protocol, including operation IDs, idempotency, server revisions, conflict responses and cursor handling. Do not assume client clocks are authoritative.

---

## 8. PWA AND OFFLINE-FIRST ARCHITECTURE

### 8.1 PWA requirements

- Web app manifest.
- Application name and short name.
- 192px and 512px icons, including maskable icon where appropriate.
- Standalone display mode.
- Theme and background colors.
- Service worker.
- Installable experience.
- Update notification when a new version is available.
- Offline fallback.
- HTTPS in production.
- **[R2]** Apple-specific metadata: `apple-touch-icon` (180px), `apple-mobile-web-app-capable`, status-bar style and title, so the home-screen icon and launch look right on iPhone.
- **[R2]** Platform-aware install guide (§4.6 Screen 13). iOS never shows an automatic install prompt.

### 8.2 Local storage

Use IndexedDB for structured offline data. Do not use localStorage as the main transaction database.

Store only the data required for the active business and offline workflows, such as:
- Recently used customers
- Products needed for sale entry
- Locally created sales
- Pending payment entries where safely supported
- Sync queue
- Sync metadata and server cursors

Define data retention and logout behavior. Shared-device users must not be able to see another user's locally cached business data.

**[R2] Keeping local data safe:**
- After sign-in, request persistent storage (`navigator.storage.persist()`). Show the result in Settings → Device storage.
- Safari may clear storage for sites that are not installed and not visited for about 7 days. Installed home-screen apps are generally exempt. When persistent storage is not granted and records are pending, encourage installing the app and syncing.
- Provide **Export unsynced records** (a JSON or CSV file the user saves) so pending records can be recovered if the device's storage is cleared or the server keeps rejecting them.
- On logout: if records are pending, warn with the count and require explicit confirmation before discarding them; then clear that user's and business's local data and service-worker caches.

### 8.3 Offline transaction workflow

1. Generate a client-side UUID for the operation and entity.
2. Validate the sale locally.
3. Save the complete transaction locally in one IndexedDB transaction.
4. Mark it as pending synchronization.
5. Show the user that the record is saved on the device but not yet backed up to the server.
6. Attempt sync when online, when the app opens, when connectivity returns, and on user request.
7. Send the idempotency key and operation payload.
8. Server validates membership, references, totals and business rules.
9. Server commits the transaction and records the idempotency result.
10. Client receives confirmation and marks the local record synchronized.
11. If the request fails or times out, retry using the same idempotency key.
12. Never remove the local pending record before server confirmation.

**[R2] Offline payments on existing sales** are allowed for sales already cached on the device. They follow the same queue and idempotency rules. The client checks against the balance it knows; the server re-checks against the authoritative balance. If the payment would exceed the balance (for example because another device recorded a payment meanwhile), the server rejects it with `payment_exceeds_balance` and the client marks it **Action required**, showing the current balance and letting the user adjust the amount or discard the entry.

Do not rely exclusively on browser Background Sync; support varies across browsers.

### 8.4 Conflict handling

- Use server-managed revisions or version numbers.
- Treat financial records and payment entries as sensitive immutable ledger events.
- Do not silently overwrite a payment, completed sale or delivery event.
- Use explicit conflict responses for incompatible updates.
- Allow safe retry of idempotent operations.
- Define behavior for a product or customer archived on another device while an offline sale references it.
- Preserve offline data until it is safely synchronized or the user explicitly resolves the conflict.
- Explain sync failures in simple language.
- **[R2]** A 401 response during sync pauses the queue and asks the user to sign in again. It never marks entries failed or discards them. After sign-in, the queue resumes only if the signed-in user and active business match the queued entries' scope.
- **[R2]** A sale referencing a customer or product archived on another device is still accepted: archived records remain valid references for history. A record deleted outright cannot happen (§5.4).

### 8.5 Offline UI states

Display:
- Online
- Offline
- Syncing
- Pending sync count
- Last successful sync
- Sync failed / action required

Make the difference between **saved on this device** and **backed up to the server** clear to the user.

### 8.6 Supported platforms and iPhone behaviour [R2]

Ledgerly is distributed only as a PWA in the MVP: no App Store or Play Store listing and no Apple developer account.

| Platform | Install | Offline | Notes |
|---|---|---|---|
| Android, Chrome (recent) | Install prompt | Full | Reference platform |
| iPhone/iPad, Safari (iOS 16.4+) | Share → Add to Home Screen | Full once installed | No automatic install prompt; separate sign-in in the installed app; web push only when installed |
| iPhone, other browsers | Depends on iOS version; guide users to Safari if unsupported | Partial | In-app browsers (e.g. WhatsApp) are not supported for installing |
| Desktop Chromium (Chrome, Edge) | Install button in address bar | Full | |
| Desktop Safari / Firefox | Use in a tab | Partial | Supported for online use |

iPhone-specific rules:
- Do not rely on Background Sync (unsupported on iOS). Sync on app open, on reconnect, when returning to the foreground and on user request.
- Assume storage can be cleared for non-installed use (§8.2).
- Test the share sheet, WhatsApp links, printing and PDF download on iOS Safari and in installed mode.

---

## 9. SECURITY, PRIVACY AND RELIABILITY

### 9.1 Security requirements

- HTTPS in production.
- Argon2id or equivalent password hashing.
- Secure session management.
- CSRF protection where cookie authentication requires it.
- Role-based access control.
- Business-level tenant isolation.
- Server-side input validation.
- SQL injection protection through safe ORM/query practices.
- Rate limiting for authentication and sensitive endpoints.
- Safe file upload validation if images are supported.
- Restrictive CORS configuration.
- Secure secrets management.
- Dependency updates and vulnerability checks.
- No credentials or secrets committed to source control.
- Avoid sensitive data in logs and analytics.

### 9.2 Privacy

- Collect only information necessary for the service.
- Explain why customer contact information is stored.
- Provide access, export and deletion workflows consistent with legal retention requirements.
- Publish a privacy policy and terms before public launch.
- Review obligations under the Nigeria Data Protection Act and applicable NDPC guidance.
- Define retention for audit logs, deleted accounts and backups.
- Do not use customer data for unrelated marketing without an appropriate legal basis and user-facing disclosures.

### 9.3 Backups and reliability

- Automated PostgreSQL backups.
- Documented restore procedure.
- Test restoration periodically.
- Health-check endpoints.
- Structured application logs with sensitive data redacted.
- Error monitoring.
- Database migration checks.
- Production environment separation from development.
- Graceful handling of temporary network and server failures.

### 9.4 Data and performance budget [R2]

Mobile data is expensive for the target users, and many use low-end Android phones.

- First load of the app shell: no more than about 300 KB of compressed JavaScript; later visits load from the service worker cache.
- Usable (interactive) within 5 seconds on a mid-range Android phone over a 3G-class connection.
- List endpoints are paginated; the dashboard loads in one summary request.
- Sync transfers only changes since the last cursor, never a full re-download.
- Images (logos, product photos) are resized on upload and never required for core flows.
- Avoid web fonts or large libraries that are not needed on the New Sale screen.

---

## 10. RECEIPTS, EXPORTS AND COMMUNICATION

### 10.1 Receipt

Every completed sale should have a unique transaction reference.

Receipt should include:
- Business name and optional logo
- Business contact details
- Transaction reference
- Date
- Customer name and contact, if available
- Itemized products
- Quantities and units
- Unit prices
- Discounts
- Total
- Amount paid
- Outstanding balance
- Payment method(s)
- Delivery status, where relevant
- Optional footer message

Allow:
- View receipt
- Print receipt
- Download PDF (**[R2]** a generated PDF file the user can save or share, not only the print dialog)
- Share through the device share sheet where supported
- Share through WhatsApp using a user-initiated action

Do not send messages automatically without user confirmation.

### 10.2 Data export

Business owners should be able to export:
- Customers
- Products
- Sales
- Sale items
- Payments
- Deliveries
- Reports

Provide CSV for structured records and PDF for readable reports/receipts. Exports must respect business authorization and include clear date ranges and currency.

### 10.3 Balance reminders and customer statements [R2]

- **Reminder message:** a short, editable text, e.g. "Hello Ada, this is Bola Fabrics. Your balance with us is ₦25,000 for purchases on 3 and 10 December. Thank you." Opened in WhatsApp (`wa.me` link with the customer's E.164 number) or the share sheet.
- **Statement:** a PDF listing every sale and payment for the customer in a date range, with opening balance, closing balance and the business's contact details.
- Both are user-initiated. Nothing is sent automatically.
- Each prepared reminder is recorded in the audit log and shown on the customer's history ("Reminder prepared, 16 Dec 2026, by Bola").

---

## 11. REPORTING DEFINITIONS

Use consistent definitions across dashboard, reports and exports.

- **Gross sales:** Sum of completed (non-voided) sale totals after line and order discounts, by `sale_date`.
- **Net sales:** **[R2]** Equal to gross sales in the MVP, because refunds are out of scope. Voided sales are excluded from both.
- **Payments received:** **[R2]** Sum of `recorded` payments whose `payment_date` falls in the selected period (business-local).
- **Outstanding balance:** Amount due on valid sales minus net valid payments allocated to those sales.
- **Pending deliveries:** Deliveries not yet delivered, failed or cancelled, according to the selected status definition.
- **Transaction count:** Number of completed sales in the selected period.

Clearly label each metric. A sale created today but paid next week should appear in sales and payment reports according to their respective dates.

Use business-local date boundaries for daily, weekly and monthly reports.

---

## 12. TESTING AND QUALITY ASSURANCE

### 12.1 Backend tests

Test:
- Registration and login.
- Password reset behavior.
- Business creation and membership.
- Role permissions.
- Tenant isolation.
- Customer CRUD.
- Product CRUD.
- Sale creation with one item.
- Sale creation with multiple items.
- Custom sale items.
- Discounts and totals.
- Full payment.
- Partial payment.
- Multiple payments.
- Payment overrun prevention.
- Void behavior (sale void also voids its payments).
- **[R2]** Editing rule (§5.4): customer and discount locked after first payment.
- **[R2]** Phone normalization (§5.7) and rounding parity with the frontend (§5.5).
- **[R2]** Status and error-code lists match between backend and frontend.
- Delivery status transitions.
- Audit events.
- Idempotent create-sale requests.
- Idempotent payment requests.
- Concurrent payment requests.
- Report calculations.
- Export authorization.

### 12.2 Frontend tests

Test:
- Authentication forms.
- Business onboarding.
- Responsive navigation.
- Dashboard loading and empty states.
- Customer and product search.
- New-sale calculations.
- Form validation.
- Payment recording.
- Delivery updates.
- Receipt rendering.
- Offline indicators.
- Pending sync indicators.
- Error and retry states.
- Keyboard accessibility.

### 12.3 PWA and offline tests

Test on:
- Android Chrome
- iOS Safari
- Desktop Chromium-based browser

Test:
- Installation
- App launch from home screen
- Offline app shell
- Offline sale creation
- Device restart with pending records
- Reconnection and synchronization
- Retry after timeout
- Duplicate request prevention
- Conflict handling
- Update flow
- Logout and local-data isolation
- **[R2]** Install guide shows the right instructions per platform and hides when installed
- **[R2]** Session expiry while offline: queued records survive re-sign-in and then sync
- **[R2]** Offline payment rejected for overpayment becomes Action required
- **[R2]** Persistent-storage request and Export unsynced records
- **[R2]** WhatsApp reminder link opens with a correctly formatted number on Android and iPhone

### 12.4 Acceptance criteria

The MVP is acceptable when a real business owner can:

1. Register and create a business.
2. Add a customer.
3. Add a product or use a custom sale item.
4. Record a sale with multiple items.
5. Record full or partial payment.
6. See the correct remaining balance.
7. Record subsequent payments without losing payment history.
8. Track delivery independently of payment.
9. Search previous transactions.
10. View accurate dashboard and reports.
11. Export business records.
12. Install the PWA on a supported device.
13. Record a sale offline after initial setup.
14. Synchronize offline records without duplicates.
15. Trust that another business cannot access their records.
16. **[R2]** Install Ledgerly on an iPhone from Safari without any app store, and record a sale offline there.
17. **[R2]** Send a customer a balance reminder through WhatsApp.

---

## 13. DEVELOPMENT PHASES

### Phase 1 — Foundation

- Initialize repository and project structure.
- Configure Next.js and FastAPI.
- Configure PostgreSQL.
- Configure Docker Compose.
- Configure environment variables.
- Set up design tokens and component library.
- Create SQLAlchemy models.
- Create initial Alembic migrations.
- Add health checks and basic CI.

**Deliverable:** Running frontend, backend and database with documented local setup.

### Phase 2 — Authentication and business setup

- Registration and login.
- Session handling.
- User profile.
- Business creation.
- Business membership.
- Active business context.
- Onboarding screens.

**Deliverable:** A user can securely create an account and business.

### Phase 3 — Main interface

- Mobile navigation.
- Desktop sidebar.
- Dashboard.
- Summary cards.
- Recent transactions.
- Empty and loading states.
- Responsive design.

**Deliverable:** Complete application shell connected to real API data.

### Phase 4 — Core business records

- Customer management.
- Product management.
- Sales and sale items.
- Payment ledger.
- Outstanding balances.
- Delivery tracking.
- Audit history.

**Deliverable:** End-to-end online business record-keeping workflow.

### Phase 5 — PWA and offline support

- Manifest and icons.
- Service worker.
- IndexedDB.
- Local transaction storage.
- Sync queue.
- Idempotent synchronization.
- Conflict handling.
- Offline and sync UI.
- **[R2]** Install guide (Screen 13), persistent storage, unsynced-record export.
- **[R2]** Session-expiry handling for the sync queue.

**Deliverable:** Tested installable PWA with safe offline sales recording.

### Phase 6 — Reports and exports

- Dashboard metrics.
- Sales reports.
- Payments and debts.
- Customer and product reports.
- CSV and PDF exports.
- Receipts and sharing.
- **[R2]** Balance reminders and customer statements.

**Deliverable:** Useful business summaries and portable records.

### Phase 7 — Quality and launch readiness

- Automated tests.
- Security review.
- Tenant-isolation review.
- Mobile device testing.
- Offline synchronization testing.
- Backup and restore test.
- Deployment configuration.
- Documentation.
- Privacy policy and terms review.

**Deliverable:** Production-ready MVP candidate.

---

## 14. SUGGESTED REPOSITORY STRUCTURE

```text
ledgerly/
├── frontend/
│   ├── public/
│   │   ├── icons/
│   │   ├── images/
│   │   └── manifest.json
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── dashboard/
│   │   │   ├── sales/
│   │   │   ├── customers/
│   │   │   ├── products/
│   │   │   ├── payments/
│   │   │   └── deliveries/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── services/
│   │   ├── store/
│   │   ├── offline/
│   │   └── types/
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── middleware/
│   │   ├── utils/
│   │   └── main.py
│   ├── migrations/
│   ├── tests/
│   └── requirements.txt
├── docs/
│   ├── PRD.md
│   ├── DATABASE.md
│   ├── API.md
│   └── ARCHITECTURE.md
├── docker-compose.yml
├── .env.example
└── README.md
```

The coding agent may refine this structure, but must preserve clear separation of concerns and maintainability.

---

## 15. DEPLOYMENT AND ENVIRONMENTS

Provide separate development, staging and production configuration.

Expected components:
- Frontend hosting that supports Next.js.
- Backend hosting for FastAPI.
- Managed PostgreSQL or securely managed PostgreSQL infrastructure.
- Object storage for business logos and product images if needed.
- HTTPS and domain configuration.
- Automated database backups.
- Error monitoring and health checks.

Do not hard-code provider-specific assumptions into business logic. Keep deployment configuration and secrets environment-based.

The frontend and backend must be deployed under a configuration that supports secure cookies, CSRF protection and the required API access patterns.

---

## 16. MVP PRIORITY MATRIX

| Feature | MVP priority |
|---|---|
| Account registration and login | Must have |
| Business onboarding | Must have |
| Dashboard | Must have |
| Customer management | Must have |
| Product management | Must have |
| Custom sale items | Must have |
| Sales and transaction history | Must have |
| Multiple sale items | Must have |
| Partial and multiple payments | Must have |
| Outstanding balance tracking | Must have |
| Delivery tracking | Must have |
| Search and filters | Must have |
| PWA installation | Must have |
| Offline sale recording | Must have |
| Safe synchronization | Must have |
| Business data isolation | Must have |
| Basic reports | Must have |
| CSV export | Must have |
| PDF receipt | Important |
| WhatsApp sharing | Important |
| **[R2]** Install guide (iPhone and Android) | Must have |
| **[R2]** Offline-data protection (persistent storage, session-expiry safety, unsynced export) | Must have |
| **[R2]** Balance reminders via WhatsApp | Important |
| **[R2]** Customer statements (PDF) | Important |
| **[R2]** Phone-code (OTP) sign-in | Later |
| **[R2]** Expenses and profit | Later |
| **[R2]** Refunds | Later |
| Advanced inventory | Later |
| AI insights | Later |
| Subscription billing | Later |
| Payment gateway | Later |

---

## 17. PRODUCT PRINCIPLES AND FINAL REQUIREMENTS

1. Simplicity is more important than feature count.
2. The application must be mobile-first.
3. The main sale-recording workflow must be fast and intuitive.
4. Do not force users to configure inventory or accounting features they do not need.
5. Use Nigerian naira as the default currency, but support other currencies at business level.
6. Support Nigerian phone numbers while allowing international formats.
7. Preserve historical transaction information.
8. Treat payments as auditable financial records.
9. Keep delivery and payment status independent.
10. Make offline status and synchronization understandable.
11. Never claim an offline record is backed up until the server confirms it.
12. Keep each business's data isolated.
13. Allow owners to export their records.
14. Use accessible, responsive and visually consistent UI.
15. Do not ship mock data as if it were real business data.
16. Do not implement advanced features at the expense of core reliability.
17. Document assumptions and unresolved decisions.
18. Test the complete business workflow, not only individual screens.

---

## 18. DEFINITION OF THE FINISHED MVP

Ledgerly's first release should successfully replace the basic handwritten sales logbook for a small business.

A business owner must be able to record:

- What was sold
- Who bought it
- The quantity
- The price
- How much was paid
- How much is still owed
- How to contact the customer
- Where the order should be delivered
- Whether the order has been delivered

The owner must be able to retrieve the record, understand the business's basic performance and safely retain records even when internet connectivity is unreliable.

**The product succeeds when a small business owner can confidently stop relying on a paper notebook for everyday sales records and use Ledgerly instead.**

---

## 19. DECISIONS LOG AND OPEN QUESTIONS [R2]

### 19.1 Decisions

| # | Decision | Reason | Section |
|---|---|---|---|
| D1 | Distribute as a PWA only; no app stores in the MVP | Avoids Apple developer enrolment and review; one codebase for iPhone, Android and desktop | §8.6 |
| D2 | Refunds out of the MVP; remove `refunded` status | Keeps the payment ledger simple; voids cover mistakes | §5.2 |
| D3 | Financial fields locked after first payment; corrections by void and re-record | Keeps receipts already given to customers truthful | §5.4 |
| D4 | Server assigns transaction numbers; device reference until synced | Prevents duplicate numbers from offline devices | §5.6 |
| D5 | Offline payments allowed; server re-checks balance | Collecting debts often happens without signal; the server stays authoritative | §8.3 |
| D6 | Phone numbers stored in E.164, +234 default | Reliable search, WhatsApp links and future phone sign-in | §5.7 |
| D7 | Half-up rounding at line level on client and server | Totals match between the phone and the server | §5.5 |
| D8 | PDF means a generated file | Users need a file to share on WhatsApp, not a print dialog | §10.1 |
| D9 | "Records" is the name of the sales history | One word in navigation, headings and help | §3.3 |

### 19.1a Implementation status (16 December 2026)

Implemented: D1 (install guide, iOS handling), D2, D3 (existing rule confirmed), D4, D5, D6, D7 (existing), D9 (Records naming), offline-data protection (§8.2, §8.4), reminders and statements (§10.3), standard status vocabulary (§5.9) with contract tests.

Not yet implemented: D8 — receipts and statements use the browser's print dialog ("Print / Save PDF"), not a generated PDF file; payment-status and delivery-status filters on reports (the API ignores them).

### 19.2 Open questions

| # | Question | Needed before |
|---|---|---|
| Q1 | Final product name and domain (the name must stay configurable) | Public launch |
| Q2 | Which provider and channel for phone-code sign-in (SMS or WhatsApp), and its cost per message | Starting OTP work |
| Q3 | Should expenses come before or after multi-user staff accounts in the next release? | Post-MVP planning |
| Q4 | Hosting provider and region for the database (latency to Nigeria and data-protection requirements) | Staging deployment |
| Q5 | Data retention periods for audit logs, deleted accounts and backups (NDPA review) | Public launch |

