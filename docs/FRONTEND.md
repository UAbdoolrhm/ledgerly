# Ledgerly Frontend Guide

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind 4 ·
TanStack Query · React Hook Form + Zod · `decimal.js` · Vitest

---

## 1. Project layout

```
frontend/
├── public/
│   ├── manifest.webmanifest      # PWA manifest (standalone, navy theme)
│   ├── sw.js                     # custom service worker (see §4)
│   └── icons/                    # generated PNG set (npm run icons)
├── scripts/generate-icons.mjs    # regenerates icons from the Logo mark
├── src/
│   ├── app/
│   │   ├── (auth)/               # login, signup, forgot/reset password
│   │   ├── (app)/                # authenticated shell: dashboard, records,
│   │   │                         #   sales/new, customers, products, payments,
│   │   │                         #   deliveries, reports, settings, help
│   │   ├── onboarding/           # create first business
│   │   ├── legal/                # privacy, terms (standalone chrome)
│   │   ├── offline/              # SW fallback page
│   │   ├── layout.tsx            # fonts, metadata, theme boot script, SW register
│   │   └── icon.svg              # favicon (generated)
│   ├── components/
│   │   ├── ui/                   # Button, Input, Card, Dialog, Toast, Table…
│   │   ├── shell/                # AppShell, bottom nav, PageHeader, MoreSheet
│   │   ├── sales/ records/ customers/ products/ reports/ dashboard/
│   │   ├── legal-page.tsx        # shared chrome for standalone pages
│   │   └── service-worker-register.tsx
│   ├── hooks/                    # use-auth, use-sync, use-theme, use-business-settings
│   ├── services/                 # API clients (auth, sales, reports…)
│   ├── offline/                  # IndexedDB, sync queue, save-sale, sync-engine
│   ├── lib/                      # money, validation, dates, filters, units, brand
│   └── types/api.ts              # shared API types (mirror of backend schemas)
└── vitest.config.ts / vitest.setup.ts
```

**Import alias**: `@/` → `src/` (tsconfig + vitest).

---

## 2. Design system

Tokens are CSS custom properties in `globals.css` (light + dark via
`[data-theme]`); components must use tokens, not hard-coded colors.

| Token | Role |
|---|---|
| `--green` / `--green-ring` | Primary brand green `#168568` (actions, focus) |
| `--navy` / `--ink` | Brand navy `#101C2C` (logo tile, headings) |
| `--bg` `--surface` `--muted` | Page / card / subtle backgrounds |
| `--text` `--text-secondary` | Primary / secondary text |
| `--border` `--border-strong` | Hairlines / emphasized borders |
| `--error` `--error-soft` · `--success*` · `--warning*` | Status colors |
| `--radius-card` `--radius-control` | 16px cards / 10px controls |
| `--shadow-card` | Card elevation |

Rules:
- **Mobile-first**: targets ≥ 44px tap areas, bottom navigation with the
  central **Add Sale** action (`shell/nav-items.ts` is the single nav source).
- **Money**: never render raw numbers — use `<Money>` / `formatMoney`
  (`lib/money.ts`, `decimal.js`, tabular numerals).
- **Dates**: `lib/dates.ts` formats in the business timezone
  (`business.tz`), not the device locale, for report periods.
- Brand strings come from `lib/brand.ts` only — never hard-coded in components.
- Accessibility: every control has a label, dialogs trap focus, `role="alert"`
  on form errors, `aria-current` on active nav.

---

## 3. Data flow

- `services/*.ts` are the only place that talks to the API (`apiFetch` adds
  base URL, CSRF header, error envelope parsing, 401 → logout handling).
- TanStack Query for server state: `queryKey` factories live next to the hook
  (`use-business-settings.ts`); mutations invalidate explicitly — no global
  refetch storms.
- Auth state: `use-auth` (boot via `GET /auth/me`, `signIn/signUp/signOut`,
  session-expired listener → `/login?expired=1`). `signOut` clears IndexedDB
  **and** Cache Storage (shared-device rule, PRD §8.2).
- Forms: React Hook Form + Zod schemas from `lib/validation.ts` (dual-side
  validation — the same rules exist on the backend schemas).

---

## 4. Offline & PWA (PRD §8)

### Service worker (`public/sw.js`)
- **Navigations**: network-first → cached copy → `/offline` fallback.
- **Immutable assets** (`/_next/static/*`, icons, manifest, fonts): cache-first.
- **`/api/*` is never cached** — business data lives in IndexedDB only, so a
  shared device can't leak another account's responses. Cache Storage is wiped
  on logout.
- `SKIP_WAITING` message support pairs with `service-worker-register.tsx`
  ("new version available" banner → reload).

### IndexedDB layer (`src/offline/`)
- `idb.ts` — DB with stores for cache + queue; **scoped `user:business`** so
  logout/switch never leaks data across accounts.
- `queue.ts` — `OfflineQueue`: enqueue → pending → syncing → synced (deleted)
  / failed (retry) / conflict (parked, surfaced as "Action needed").
  Re-enqueueing an `idempotency_key` is idempotent.
- `save-sale.ts` — sale save path: online → direct POST (with
  `Idempotency-Key`); offline → queue + local cache, badge "Pending sync".
- `sync-engine.ts` — drains the queue on mount/reconnect/manual "Sync now",
  pushes `POST /sync/pull` results into cache, emits `SyncState` for the
  indicator.

### Installability
- `manifest.webmanifest`: standalone, `start_url: /dashboard`, navy theme,
  192/512 + maskable icons, shortcuts (New sale / Records / Customers).
- Icons are **generated** from the Logo geometry: `npm run icons`
  (`scripts/generate-icons.mjs`, uses `sharp`) — edit the mark in
  `components/logo.tsx`, then re-run.

---

## 5. Tests (Vitest + Testing Library)

```bash
npm test           # single run (also: npm run test:watch)
```

- Config: `vitest.config.ts` (jsdom, `@/` alias, setup imports
  `@testing-library/jest-dom/vitest`).
- What is covered:
  - `lib/__tests__/money.test.ts` — sale totals, discounts, clamping,
    no-float-artifact guarantees, payment-state derivation, formatting.
  - `lib/__tests__/validation.test.ts` — sale/payment schemas incl. edge
    cases (qty 0, overpayment, delivery address, method required).
  - `lib/__tests__/filters.test.ts` — search, phone deep-links, CSV escaping.
  - `offline/__tests__/queue.test.ts` — queue lifecycle, scope isolation,
    idempotency, retry/conflict behavior.
  - `components/shell/__tests__/nav-items.test.ts` — navigation contract.
  - `components/ui/__tests__/empty-state.test.tsx` — empty/error states.
- Keep new tests pure-logic first; add component tests for interactive flows.

---

## 6. Lint & build gates

```bash
npm run lint       # eslint (0 errors required)
npm run build      # type-check + production build (0 errors required)
npm test           # 56 tests must pass
```

**Documented rule configuration** (`eslint.config.mjs`):
`react-hooks/set-state-in-effect` is **disabled**. This app intentionally uses
synchronous `setState` inside effects for four bootstrap/subscription
patterns where deferring to an event would lose correctness:

1. post-hydration external-store sync (`use-theme` — avoids SSR hydration
   mismatches);
2. session bootstrapping (`use-auth` — `refresh()` on mount);
3. dialog reset-on-open (form state reset when `open` flips);
4. loading-state initialization in data-fetch pages.

Restructuring these to satisfy the rule (e.g., `useSyncExternalStore` for the
theme, `react-query` rewrites for every list page) risks hydration regressions
for no behavioral gain. Every other `react-hooks` rule remains enabled; new code
should prefer deriving state or resetting in event handlers where practical.

---

## 7. Adding a screen (checklist)

1. Page under `src/app/(app)/<name>/page.tsx` (client component, `"use client"`).
2. Service method in `src/services/*.ts` via `apiFetch`.
3. Route in `nav-items.ts` if it belongs in More/secondary nav.
4. Backend endpoint + test (see `docs/API.md` / `docs/DATABASE.md`).
5. `npm run lint && npm test && npm run build` — all green before commit.
