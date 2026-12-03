# Ledgerly Database Reference

PostgreSQL 17 · Alembic migrations · 17 tables

Local development connection details (host, role, password, how the database was
installed) live in [`LOCAL_DEV_DB.md`](./LOCAL_DEV_DB.md). Tests use a separate
`ledgerly_test` database (see §5).

---

## 1. Conventions

### Money — never floats
- **Money columns**: `NUMERIC(14,2)` exposed through a SQLAlchemy `Money` type
  decorator (`app/models/base.py`) that always returns a 2-dp `decimal.Decimal`
  with `ROUND_HALF_UP`. SQLite stores floats, so the decorator re-quantizes on
  read — every comparison in Python happens on `Decimal`.
- **Quantity columns**: `NUMERIC(14,3)` via the equivalent `Quantity` type
  (units can be fractional: 2.5 yards).
- Frontend mirrors this with `decimal.js` (`frontend/src/lib/money.ts`).
- No column anywhere uses `FLOAT`/`DOUBLE PRECISION` for amounts.

### Identifiers & timestamps
- Primary keys: `uuid` (generated app-side, UUID4).
- Timestamps: `timestamptz` (`created_at`, `updated_at`, `voided_at`, …).
- `sales.sale_date` is a `date` in the **business's timezone** (reporting grain
  depends on it, not on the server clock).
- Soft delete: `archived_at` (customers, products) / `deleted_at` (users) /
  `voided_at` + `reason` (sales, payments). Rows are never hard-deleted once
  referenced.

### Multi-tenancy
Every tenant-scoped table carries `business_id → businesses.id ON DELETE CASCADE`.
All repository queries filter by the active business from the request context;
cross-tenant access returns 404. `audit_logs`, `notifications` and
`sync_operations` are also business-scoped.

### Optimistic concurrency
`sales.version` (integer) guards concurrent edits — updates bump the version and
mismatch → 409.

---

## 2. Tables

### Identity & tenancy
| Table | Purpose | Key columns |
|---|---|---|
| `users` | Accounts | `email?` (nullable — phone-only possible), `password_hash` (Argon2id), `is_active`, `deleted_at` |
| `businesses` | Tenant root | `name`, `slug?`, `business_type`, `owner_user_id`, `currency_code`, `timezone`, `is_active` |
| `business_memberships` | User↔business roles | `role` (viewer/staff/admin/owner), `status` (active/invited), `invited_by` |
| `business_settings` | Per-business prefs | `receipt_footer?`, `receipt_show_logo`, `default_payment_method?`, `low_stock_alert_enabled`, `notification_preferences` (jsonb) |

### Catalog
| Table | Purpose | Key columns |
|---|---|---|
| `customers` | Directory | `full_name`, `phone_number?`, `email?`, `address?`, `notes?`, `created_by`, `archived_at?` |
| `product_categories` | Grouping | `name`, `normalized_name` (unique per business) |
| `products` | Sellable items | `name`, `sku?`, `selling_price`, `cost_price?`, `unit`, `stock_quantity?`, `track_inventory`, `is_active`, `archived_at?` |

### Transactions
| Table | Purpose | Key columns |
|---|---|---|
| `sales` | The transaction | `transaction_number` (human ref, unique per business), `sale_date`, `currency_code`, `subtotal`, `discount_amount`, `total_amount`, `status` (draft/completed/voided), `void_reason?`, `version` |
| `sale_items` | **Immutable snapshots** | `product_id?` (link), `product_name_snapshot`, `sku_snapshot?`, `quantity`, `unit`, `unit_price`, `discount_amount`, `line_total` — price/name captured at sale time so later catalog edits never rewrite history |
| `payments` | **Append-only** money in | `amount`, `payment_method`, `payment_reference?`, `payment_date`, `status` (recorded/voided), `voided_at?`, `void_reason?`, `recorded_by` — corrections are void + re-record, never UPDATE in place |
| `deliveries` | Fulfilment | `sale_id`, `status`, `recipient_name?`, `address_snapshot?`, `expected_delivery_at?`, `delivered_at?` |
| `sale_status_history` | Sale state trail | `previous_status?`, `new_status`, `reason?`, `changed_by` |
| `delivery_status_history` | Delivery state trail | `previous_status?`, `new_status`, `notes?`, `changed_by` |
| `inventory_movements` | Stock ledger | `product_id`, `movement_type` (sale/sale_void/adjustment/receipt), `quantity_delta` (signed), `reference_type?`/`reference_id?` |

### Operations
| Table | Purpose | Key columns |
|---|---|---|
| `notifications` | In-app alerts | `user_id`, `notification_type`, `title`, `body`, `payload?` (jsonb), `read_at?` |
| `audit_logs` | Who did what | `action`, `entity_type`, `entity_id`, `before_data?`/`after_data?` (jsonb), `reason?`, `ip_address?` |
| `sync_operations` | **Idempotency ledger** | `idempotency_key` (unique), `operation_type`, `entity_type`, `entity_id`, `request_hash`, `result_status`, `result_payload?` (jsonb) — replaying a key returns the stored result instead of double-applying |

### Relationships (summary)

```
users ──< business_memberships >── businesses ──< business_settings
                                    │
                                    ├──< customers ──< sales ──< sale_items
                                    │                  │  └──< payments
                                    │                  ├──< deliveries ──< delivery_status_history
                                    │                  └──< sale_status_history
                                    ├──< products ──< inventory_movements
                                    │      └──> product_categories
                                    ├──< audit_logs / notifications / sync_operations
```

---

## 3. Migrations

- Tool: **Alembic** (`backend/alembic.ini`, `backend/migrations/versions/`).
- Single baseline: `0001_initial.py` — create/drop all 17 tables.

```bash
cd backend
.venv/Scripts/python -m alembic upgrade head      # apply
.venv/Scripts/python -m alembic downgrade base    # rollback
.venv/Scripts/python -m alembic revision --autogenerate -m "describe change"
```

Rules: migrations are additive and reviewed; destructive changes ship as a new
revision with a rollback path; never edit an applied revision.

---

## 4. Backup & retention

- Nightly logical backups (`pg_dump`) with a documented retention window;
  restore is rehearsed periodically (PRD §11).
- On account deletion: personal data is purged from active systems within the
  retention window; audit rows keep only what legal obligations require.

---

## 5. Test database strategy

Documented in `backend/tests/conftest.py`:

1. `TEST_DATABASE_URL` env var wins when set.
2. Otherwise the local PostgreSQL `ledgerly_test` database is used
   (auto-created if reachable).
3. If Postgres is unreachable, tests fall back to a temp SQLite file — the
   schema uses portable types so the suite passes on both engines.

Every test runs in a transaction that rolls back (or uses a fresh schema), so
the suite is re-runnable and leaves no data behind.

```bash
cd backend
.venv/Scripts/python -m pytest        # 127 tests
```
