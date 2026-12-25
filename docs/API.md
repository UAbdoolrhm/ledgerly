# Ledgerly API Reference

Base URL (development): `http://localhost:8000/api/v1` — see `.env.example` and
`docs/ARCHITECTURE.md` for production hosting. All responses are JSON
(`snake_case`) except CSV exports.

---

## 1. Conventions

### Authentication
- **Session**: httpOnly cookie `ledgerly_session` (JWT, 60-minute lifetime, `SameSite=Lax`;
  `Secure` when `COOKIE_SECURE=true`). Never readable from JavaScript.
- **Active business**: cookie `ledgerly_business` (JS-readable) plus optional
  `X-Business-Id` header — the backend resolves which business's data you are
  acting on. Membership is re-verified per request.
- **CSRF**: double-submit. `GET /auth/csrf` sets cookie `ledgerly_csrf`; every
  mutating request (POST/PATCH/PUT/DELETE) must send the same value in the
  `X-CSRF-Token` header. The frontend does this automatically in
  `src/services/client.ts`.
- **Password reset**: single-use, 30-minute token delivered by email
  (`POST /forgot-password` → `POST /reset-password`).

### Error envelope
Every expected failure uses one shape:

```json
{ "error": { "code": "email_taken", "message": "An account with this email already exists.", "details": null } }
```

| Status | Meaning |
|---|---|
| 400 | `AppError` — generic bad request |
| 401 | Not signed in / invalid session |
| 403 | Signed in but not allowed (role, CSRF, cross-tenant) |
| 404 | Not found **or** belongs to another tenant (never leak existence) |
| 409 | Conflict (duplicate email, concurrent modification) |
| 422 | Validation failure (`details` carries field errors) |
| 429 | Rate limited (`Retry-After` header set) |

### Pagination
List endpoints accept `limit` (1–200, default 50) and `offset` (default 0) and
return:

```json
{ "items": [ … ], "limit": 50, "offset": 0, "total": 137 }
```

### Idempotency
`POST /sales` and `POST /sales/{id}/payments` accept an `Idempotency-Key`
header (UUID from the client). The server records the key in `sync_operations`;
replaying the same key returns the original result instead of double-posting.
The offline sync queue relies on this.

### Multi-tenancy
Every business row carries `business_id`; repositories always filter by the
active context's business. Cross-tenant reads return 404. Role hierarchy:
`viewer < staff < admin < owner` (`require_roles` dependency).

### Rate limits
Auth write endpoints (`login`, `register`, `forgot-password`, `reset-password`,
`change-password`) are limited per IP (default 20/min, configurable via
`AUTH_RATE_LIMIT`) → 429.

---

## 2. Endpoints

### Auth — `/auth`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | — | Create account + session (201). Body: `full_name`, `email`, `password` (≥8), `phone_number?` |
| POST | `/auth/login` | — | Email + password → session cookie |
| POST | `/auth/logout` | session | Clears session cookie |
| POST | `/auth/refresh` | refresh | Rotates the session token |
| POST | `/auth/forgot-password` | — | Emails a reset token (always 200 — no account enumeration) |
| POST | `/auth/reset-password` | — | Body: `token`, `new_password` |
| GET | `/auth/csrf` | — | Sets `ledgerly_csrf` cookie |
| GET | `/auth/me` | session | `{ user, businesses: [{ id, name, role, currency_code, timezone }] }` |
| POST | `/auth/change-password` | session | Body: `current_password`, `new_password` (rate-limited) |
| PATCH | `/auth/profile` | session | Update `full_name` / `phone_number` → `UserOut` |

### Businesses — `/businesses`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/businesses` | session | Create business (owner) + membership (201) |
| GET | `/businesses` | session | Businesses the user belongs to |
| GET | `/businesses/current` | session + business | Active business (404 when none) |
| PATCH | `/businesses/current` | staff+ | Update profile fields (`null` clears) |
| GET | `/businesses/current/settings` | session | Receipt/notification preferences |
| PATCH | `/businesses/current/settings` | staff+ | Update preferences |
| GET | `/businesses/current/members` | session | Members with roles + invite status |
| POST | `/businesses/current/invitations` | owner/admin | Invite by email (201) |
| POST | `/businesses/{id}/activate` | session | Switch/confirm active business context |

### Customers — `/customers`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/customers` | session | Search `?q=` (name, email, or phone in any format — `0803…` finds `+234803…`), `?include_archived=`, paginated. Each row includes `total_purchases`, `outstanding_balance`, `last_purchase_at` |
| POST | `/customers` | staff+ | Create (201) |
| GET | `/customers/{id}` | session | Single customer |
| PATCH | `/customers/{id}` | staff+ | Partial update |
| DELETE | `/customers/{id}` | staff+ | **Soft archive** (`archived_at` set; sales keep working) |
| POST | `/customers/{id}` | staff+ | Body `{ "action": "restore" }` — undo archive |
| GET | `/customers/{id}/sales` | session | Customer's transactions with payment status |
| GET | `/customers/{id}/summary` | session | Totals: `total_purchases`, `total_amount_paid`, `outstanding_balance`, `sale_count`, `most_recent_purchase`, `last_reminder_at` |
| GET | `/customers/{id}/statement` | session | `?from=&to=` (business-local dates). Charges (completed sales) and credits (recorded payments) with `opening_balance`, running `balance` per entry and `closing_balance` (PRD §10.3) |
| POST | `/customers/{id}/reminders` | staff+ | Prepare a balance reminder: returns `message` and `whatsapp_url`, records audit event `customer.reminder_prepared`. Never sends anything (201; 422 `no_outstanding_balance`) |

Phone numbers on every resource are normalized to E.164 (`+2348031234567`) on input;
local Nigerian input (`0803 123 4567`) uses +234 (PRD §5.7).

### Products — `/products`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/products` | session | Search `?q=`, `?include_archived=`, paginated |
| POST | `/products` | staff+ | Create (201) |
| GET | `/products/{id}` | session | Single product |
| PATCH | `/products/{id}` | staff+ | Partial update |
| DELETE | `/products/{id}` | staff+ | Soft archive |
| GET | `/product-categories` | session | List categories |
| POST | `/product-categories` | staff+ | Create (201) |
| PATCH | `/product-categories/{id}` | staff+ | Rename |

### Sales — `/sales`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/sales` | session | Filter `?status=`, `?payment_status=`, `?q=`, `?date_from=`, `?date_to=`, paginated |
| POST | `/sales` | staff+ | Create (201). **`Idempotency-Key`** header. Items snapshot `product_name`/`unit_price` at sale time |
| GET | `/sales/{id}` | session | Sale + items + payments + delivery |
| PATCH | `/sales/{id}` | staff+ | Edit (allowed while not completed) |
| POST | `/sales/{id}/complete` | staff+ | Mark completed (immutable totals) |
| POST | `/sales/{id}/void` | admin/owner | Void with `reason` — record kept, never deleted |
| GET | `/sales/{id}/receipt` | session | Receipt payload (footer/logo from settings) |

### Payments — `/payments`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/payments` | session | All payments, `?sale_id=`, `?status=`, paginated |
| GET | `/sales/{id}/payments` | session | Payment history for a sale (append-only) |
| POST | `/sales/{id}/payments` | staff+ | Record part/full payment (201). **`Idempotency-Key`** header. Amount ≤ balance enforced |
| POST | `/payments/{id}/void` | admin/owner | Void with `reason`; balance recalculates |

### Deliveries — `/deliveries`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/deliveries` | session | Filter `?status=`, paginated |
| GET | `/deliveries/{id}` | session | Single delivery |
| PATCH | `/deliveries/{id}` | staff+ | Update address/notes/ETA |
| POST | `/deliveries/{id}/status` | staff+ | `{ status, notes? }` → writes `delivery_status_history` |

### Reports — `/reports`

All reports accept `?date_from=`, `?date_to=`, `?grain=day|week|month`.

| Method | Path | Description |
|---|---|---|
| GET | `/reports/overview` | Dashboard totals: sales, payments, outstanding, low stock |
| GET | `/reports/sales` | Sales by grain (trend) |
| GET | `/reports/payments` | Collected money by method/grain |
| GET | `/reports/debts` | Customers with outstanding balances |
| GET | `/reports/products` | Best sellers / stock |
| GET | `/reports/customers` | Top customers |
| GET | `/reports/deliveries` | Delivery status distribution |
| GET | `/reports/export?report=sales\|payments\|debts\|products\|customers\|deliveries` | **CSV stream** (UTF-8 BOM) |

### Sync — `/sync` (offline queue protocol)

| Method | Path | Description |
|---|---|---|
| POST | `/sync/push` | Upload queued operations (`idempotency_key` per op). `operation_type` is one of `sale.create`, `payment.create`, `customer.create`, `product.create`; the payload is exactly the body of the matching online endpoint. Returns per-op results: `applied` / `duplicate` (with `entity_id`) or `error` (with `error.code`, `error.message`) |
| GET | `/sync/pull?since=<cursor>&limit=` | Server changes since cursor (≤500) for cache refresh |
| GET | `/sync/status` | Pending counts + server cursor for the sync indicator |

Errors are per operation; one bad entry never fails the batch. The client retries
`internal_error` automatically and parks every other code (a business-rule rejection
such as an overpayment) as **Action required**, which the user resolves in
Settings → Device storage (retry or discard). A 401 pauses the queue until the
same user signs in again; nothing is discarded.

The sale and payment payloads are pinned by `contracts/sale-create.json` and the
status lists by `contracts/statuses.json`; tests on both sides check them. Sale,
sale-item and payment bodies reject unknown fields (422) so a naming mismatch
fails loudly instead of dropping data.

---

## 3. Quick smoke test

```bash
# 1. CSRF
curl -c jar.txt http://localhost:8000/api/v1/auth/csrf
CSRF=$(grep ledgerly_csrf jar.txt | awk '{print $NF}')

# 2. Register
curl -b jar.txt -c jar.txt -H "X-CSRF-Token: $CSRF" -H "Content-Type: application/json" \
  -d '{"full_name":"Ada Obi","email":"ada@example.com","password":"password123"}' \
  http://localhost:8000/api/v1/auth/register

# 3. Create a business
curl -b jar.txt -c jar.txt -H "X-CSRF-Token: $CSRF" -H "Content-Type: application/json" \
  -d '{"name":"Ada Fabrics","business_type":"Retail"}' \
  http://localhost:8000/api/v1/businesses
```

Full end-to-end checks live in `backend/tests/` (127 tests) — run
`pytest` from `backend/`.
