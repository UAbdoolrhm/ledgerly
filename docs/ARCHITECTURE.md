# Ledgerly — Architecture

This document describes the system architecture, offline synchronization behavior, security model and deployment approach. The product requirements live in [`PRD.md`](PRD.md); engineering rules live in [`MASTER_INSTRUCTIONS.md`](MASTER_INSTRUCTIONS.md).

---

## 1. System overview

Ledgerly is a mobile-first, multi-tenant Progressive Web App with three runtime components:

```text
┌─────────────────────┐        ┌──────────────────────┐        ┌──────────────┐
│  Next.js PWA        │ HTTPS  │  FastAPI (/api/v1)   │  SQL   │  PostgreSQL  │
│  (browser, IndexedDB)│───────▶│  routes → services → │───────▶│  17 tables   │
│  service worker     │  cookie│  repositories → ORM  │        │  RLS-ready   │
└─────────────────────┘  +CSRF └──────────────────────┘        └──────────────┘
        │  offline: IndexedDB queue (idempotency keys) ──▶ sync/push when online
```

| Concern | Choice |
|---|---|
| Frontend | Next.js App Router, TypeScript, Tailwind CSS, shadcn-style components, Recharts |
| Backend | FastAPI, SQLAlchemy 2.0, Pydantic, layered `routes → services → repositories` |
| Database | PostgreSQL 16/17, UUID PKs, `NUMERIC(14,2)` money, UTC timestamps |
| Migrations | Alembic, one revision per schema change, applied at deploy |
| Auth | Argon2id password hashes, JWT in httpOnly cookie + CSRF double-submit token |
| Money | `decimal.Decimal` in Python, integer/decimal-safe math in the browser — never binary floats |

### Layering rules

- **Routes** handle HTTP only: parse/validate input, call a service, serialize output.
- **Services** own business rules and DB transaction boundaries (sale + items + initial payment commit atomically; payment posting takes a row lock on the sale).
- **Repositories** own queries and always receive the authorized `business_id` from the service layer — no query ever filters by a client-supplied tenant id directly.
- **Core** holds configuration (pydantic-settings from environment), security primitives and shared FastAPI dependencies.

### Multi-tenant isolation

1. Every tenant-owned table carries `business_id` (directly or through an enforced parent, e.g. `sale_items.business_id` mirrors its sale).
2. The session resolves the user; the active business is resolved through an **active membership row** (`owner/admin/staff/viewer`), never from a request header alone.
3. Route dependencies enforce membership + role per endpoint (viewer is read-only; staff can create sales/payments/deliveries; admin manages records/settings; owner manages members/deletion).
4. Cross-tenant reads return 404 (not 403) to avoid leaking existence.
5. Defense in depth: composite FKs or service checks ensure child rows belong to the same business as the parent; PostgreSQL Row-Level Security is optional hardening, never a substitute for application authorization.
6. Every major resource has a cross-tenant access test.

---

## 2. Financial integrity model

- **Immutable snapshots:** `sale_items` store product name, SKU, unit and price at sale time. Editing a product later never rewrites history.
- **Append-only payments:** payments are never overwritten; corrections are explicit void/refund records with a reason and an `audit_logs` row.
- **Derived status:** payment status (`unpaid / partially paid / paid`) is computed from `sale.total_amount` and the sum of valid payments — there is no mutable `balance` column to drift out of sync. (A cached aggregate, if introduced, must be reconciled transactionally against the ledger.)
- **Concurrency:** payment inserts lock the sale row (`SELECT … FOR UPDATE`), so two concurrent payments cannot overrun the amount due.
- **Idempotency:** `POST /sales`, `POST /sales/{id}/payments` and `/sync/push` operations carry an idempotency key persisted in `sync_operations` (unique per `(business_id, idempotency_key)`). Same key + same payload → original result; same key + different payload → 409.
- **No hard deletes:** sales are voided with a reason; customers/products are archived; financial rows are retained forever.
- **Audit trail:** status changes, voids, payment actions and settings changes write `audit_logs` (sanitized before/after payloads — no secrets).

---

## 3. Offline-first design (PRD §8)

### 3.1 Storage layers

| Layer | Technology | Holds |
|---|---|---|
| Server | PostgreSQL | Source of truth: all business records |
| Device | IndexedDB (via `idb`) | Per user+business: cached customers/products for sale entry, locally created sales, sync queue, sync cursors/metadata |
| Cache | Service worker | App shell assets (precached), API GET responses (network-first with cache fallback) |

`localStorage` is only used for tiny preferences (theme, last-viewed filters, brand-safe UI flags) — never for transaction data.

**Shared-device safety:** all IndexedDB stores are keyed by `userId:businessId`. Logout (and user switch) deletes the previous scope's data. Another user on the same device can never read another business's cached records.

### 3.2 Offline sale workflow

```text
user saves sale offline
  1. validate with the same Zod schema used online
  2. generate client UUID for sale + idempotency key (crypto.randomUUID)
  3. write sale + items + initial payment + queue entry in ONE IndexedDB transaction
  4. UI: "Saved on this device — not yet backed up" (Pending sync badge)
sync triggers: app open, `online` event, interval, manual "Sync now", after each save
  5. POST /sync/push { idempotency_key, operation_type, entity, payload }
  6. server validates membership, references, totals, business rules; commits atomically;
     records the idempotency result
  7. on 2xx: mark local record synced (server id + transaction number stored back)
  8. on failure/timeout: keep the record queued, retry with the SAME idempotency key,
     show a plain-language error + Retry action
  9. local pending records are NEVER deleted before server confirmation
```

Duplicate prevention: because the server de-duplicates by idempotency key, a retry after a lost response cannot create a second sale.

### 3.3 Conflict handling

- Financial records are treated as ledger events: the server never silently overwrites a payment, completed sale or delivery event.
- Non-financial entities (customer/product edits) use server-managed `updated_at`/version checks; incompatible updates return an explicit conflict response the UI surfaces for user resolution.
- If a product or customer was archived on another device while an offline sale referenced it, the server accepts the sale against the snapshot (record remains valid) or returns a documented conflict the user resolves — data is never dropped silently.
- The queue is preserved until synchronized or explicitly resolved by the user.

### 3.4 Offline UI states

Always distinguish **“saved on this device”** from **“backed up to the server”**:

| State | UI |
|---|---|
| Online | subtle/hidden indicator |
| Offline | persistent offline chip |
| Syncing | spinner + pending count |
| Pending sync | badge on affected records + count |
| Sync failed | action-required banner with Retry |
| Last sync | "Last backed up: …" in More/Settings |

### 3.5 Service worker strategy

- Precache: static app shell, offline fallback page, icons/manifest.
- Navigation requests: network-first with precached fallback (app works offline after first visit).
- API GETs: network-first with short-lived cache fallback for dashboard/lists; mutations are never cached.
- No reliance on Background Sync (inconsistent browser support); the in-app sync engine is authoritative.
- Update flow: new SW waiting → in-app "New version available" prompt → reload on confirmation.

---

## 4. Security model

- **Transport:** HTTPS only in production; `Secure` cookies; HSTS at the proxy/host.
- **Passwords:** Argon2id; no password in logs, audit rows or URLs.
- **Sessions:** JWT in httpOnly cookie (SameSite=Lax, Secure in prod), short-lived access + refresh rotation; CSRF double-submit token for every state-changing request; no long-lived bearer tokens in localStorage.
- **Authorization:** role checks server-side on every endpoint; hiding UI controls is never the enforcement point.
- **Input:** Pydantic validation on every request; allowlisted filter/sort fields; ORM parameterization (no string-built SQL).
- **Rate limiting:** authentication and sensitive endpoints throttled; failures logged without secrets.
- **CORS:** explicit origin allowlist with credentials enabled; no `*`.
- **Secrets:** environment-only (`SECRET_KEY`, DB credentials); `.env` git-ignored; `.env.example` committed with placeholders.
- **Uploads:** if logos/images are enabled, validate content type and size, store outside the DB, serve with a safe content-disposition.
- **Logs:** structured, redacted (no tokens, passwords, or full customer payloads); errors returned to clients without stack traces.
- **Dependencies:** pinned majors, periodic audit/update; no credentials in source control.
- **Privacy:** data minimization, NDPA/NDPC-aligned privacy policy before launch, defined retention for audit logs and backups, export/delete workflows for owners.

---

## 5. Reporting semantics

Reports share one set of definitions (PRD §11) and use **business-local date boundaries** (business timezone) for day/week/month buckets:

- **Gross sales** — sum of completed sale totals in period (before refunds).
- **Net sales** — gross minus recorded refunds/adjustments.
- **Payments received** — valid payment entries dated in the period (a sale created today but paid next week counts in each report on its own date).
- **Outstanding balance** — amount due on valid sales minus net valid payments.
- **Pending deliveries** — deliveries not delivered/failed/cancelled.
- **Transaction count** — completed sales in the period.

Every dashboard/report figure labels which definition it uses; sales and cash are never conflated.

---

## 6. Environments and deployment

### 6.1 Environments

| | Development | Staging | Production |
|---|---|---|---|
| Frontend | `next dev` / Docker Compose | hosted build | hosted build (Vercel/containers/Fly/Render — provider-agnostic config) |
| Backend | `uvicorn --reload` / Docker Compose | container behind HTTPS proxy | container behind HTTPS proxy |
| Database | local PostgreSQL or Compose volume | managed PG, separate instance | managed PG, automated daily backups, PITR where available |
| Secrets | `.env` (never committed) | platform secret store | platform secret store |

No provider-specific assumptions in business logic; everything is environment-driven.

### 6.2 Required configuration

See `.env.example`: `POSTGRES_*`, `SECRET_KEY`, `CORS_ORIGINS`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `ENVIRONMENT`, `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`.

Production checklist:
- `COOKIE_SECURE=true`, HTTPS everywhere (cookies + service worker require it).
- `SECRET_KEY` from a secret manager (≥ 64 random bytes).
- `CORS_ORIGINS` set to the exact frontend origin(s).
- Separate databases per environment; migrations run as a deploy step (`alembic upgrade head`) before new code serves traffic.
- Health endpoints wired to orchestrator checks: backend `/health` (liveness) and `/health/ready` (DB reachable + migrations current).

### 6.3 Backup & restore

- Automated nightly PostgreSQL backups (managed snapshot or `pg_dump` cron), retained per policy.
- Restore procedure documented and **periodically tested** against a scratch instance.
- Application data (IndexedDB) is a cache — server backup is authoritative; local data is disposable after successful sync.

### 6.4 PWA distribution

- The app is installable from its own origin (manifest + service worker + valid icons).
- iOS: Share → Add to Home Screen; Android/Chrome: Install app; desktop Chromium: Install icon.
- HTTPS is mandatory for installation and offline support.

---

## 7. Testing strategy

| Layer | Tooling | Focus |
|---|---|---|
| Backend unit/API | pytest + TestClient/httpx | business rules, money math, role permissions, tenant isolation, idempotency, concurrency, report definitions |
| Frontend unit | Vitest + Testing Library | sale/payment validation and totals, offline queue lifecycle, form errors, UI states |
| End-to-end (manual/CI) | real browser | install, offline sale creation, restart with pending records, reconnect sync, duplicate prevention, logout data isolation |
| Static | ruff, `tsc`, ESLint, `npm run build` | code health on every PR |

CI runs: backend tests → frontend lint/tests/build → Docker image build. Full PWA/offline behavior is verified on Android Chrome, iOS Safari and desktop Chromium before release (PRD §12.3).
