# AMAN Agrovet — System Architecture

## 1. Production Stack

| Layer | Technology | Hosting |
| :--- | :--- | :--- |
| **Frontend SPA** | React 19, TypeScript, Vite, Tailwind CSS, Recharts, `@vercel/analytics` | **Vercel** (`https://aman-agrovet.vercel.app`) |
| **Backend API** | Node.js, Express, TypeScript (`NodeNext` ESM) | **Render** (`https://aman-agrovet.onrender.com`) |
| **Database** | Managed PostgreSQL + Drizzle ORM | **Neon PostgreSQL** |

- **SPA Routing:** `frontend/vercel.json` rewrites `/(.*)` to `/index.html` so direct navigation and refreshes on `/reports`, `/houses`, `/settings`, etc. never return `404`.
- **Health Check:** `GET /api/health` returns `{ status: "ok", service, environment, timestamp }` for Render health checks.

## 2. Backend Module Layout (`backend/src/`)

- **`app.ts` / `server.ts` / `config/env.ts`:** Express bootstrap, `trust proxy`, security headers, configurable `CORS_ORIGIN` (comma-separated, includes `GET`, `POST`, `PATCH`, `DELETE`, `OPTIONS`), 100 KB JSON limit, and production startup checks (`JWT_SECRET >= 32 chars`, no wildcard `*` CORS).
- **`middleware/`:**
  - `auth.ts`: `requireAuth` (pinned `HS256` JWT verification + live `users.isActive` DB check) and `requireOwner` (`role === 'owner'`).
  - `rateLimit.ts`: Sliding-window rate limiters (`loginRateLimiter`: 10 requests / 15 min per IP + username; `apiRateLimiter`: 300 requests / min per IP).
  - `securityHeaders.ts`: `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `CSP`, and `HSTS` in production.
  - `errorHandler.ts`: Structured `HttpError` + PostgreSQL constraint mapping; hides internal error details in production.
- **`services/`:**
  - `inventory.service.ts`: Single source of truth for live and batch-scoped **HE Stock** (`LEFT JOIN` on `flock_batches`, date-range-aware `periodHeProduced`/`periodHeDispatched`) and **Feed Stock** (3-day pre-housing buffer, closed-batch isolation).
  - `audit.service.ts`: Transactional helper writing append-only `audit_logs` rows.
- **`controllers/` & `routes/`:**
  - `auth`, `health`, `houses`, `batches`, `users`, `auditLogs`, `dashboard`, `notifications`, `dailyProduction` (atomic `POST /api/daily-production` transaction + `409` duplicate guard), `eggProduction`, `eggSales`, `feedConsumption`, `feedStock`, and `mortality`.
- **`utils/`:**
  - `calculations.ts`: IST (`Asia/Kolkata`) `getTodayIsoDate()`, `shiftIsoDate()`, `calculateFlockAge()`, `getDateRangeBounds()`.
  - `passcode.ts`: `crypto.scryptSync` (64-byte key, 16-byte random salt) + `crypto.timingSafeEqual`.
  - `validation.ts`: `assertIsoDate`, `assertNotFutureDate`, `assertOnOrAfterHousingDate`, `assertActiveBatch`, `assertSafeInt`, `assertSafeDecimalKg`, `sanitizeOptionalText`.

## 3. RBAC Matrix

| Endpoint Group | `manager` | `owner` |
| :--- | :---: | :---: |
| `POST /api/auth/login`, `GET /api/health` | Public | Public |
| `GET /api/auth/me`, `/api/dashboard`, `/api/notifications` | Yes | Yes |
| `GET /api/houses`, `/api/batches` | Yes | Yes |
| `GET /api/egg-sales/summary`, `/api/feed-stock/summary` | Yes | Yes |
| `POST /api/daily-production`, `/api/egg-production`, `/api/mortality`, `/api/feed-consumption`, `/api/feed-stock`, `/api/egg-sales` | Yes | Yes |
| `GET /api/egg-production`, `/api/egg-sales`, `/api/feed-consumption`, `/api/feed-stock`, `/api/mortality` | **403** | **Yes** |
| `PATCH` / `DELETE` / `VOID` on all operational records | **403** | **Yes** |
| `POST` / `PATCH` on `/api/houses`, `/api/batches`, `/api/users` & `GET /api/audit-logs` | **403** | **Yes** |

## 4. Frontend Architecture (`frontend/src/`)

- **Networking (`services/apiClient.ts`):**
  - Reads `VITE_API_BASE_URL` (expects `/api` suffix, defaults to `'/api'`).
  - 15-second `AbortController` timeout on all `fetch()` calls.
  - Up to 2 automatic retries with backoff (`400ms`, `900ms`) for safe `GET` requests only (mutations are never auto-retried).
  - Global `401` handler clearing stale tokens/caches and redirecting to `/login`.
  - 5-minute in-memory cache + in-flight deduplication for `fetchHouses()`, invalidated on house mutations or logout.
- **Global Resilience (`components/common/NetworkStatusBanner.tsx`):** Listens to `window` `online`/`offline` events to alert shed supervisors immediately on signal loss/recovery.
- **Modular Page Structure:**
  - `pages/dashboard/DashboardPage.tsx` — Active-batch-only KPIs, hen-day `HD %`, zero-active-batches banner, supervisor default house filter.
  - `pages/add/` — `AddDataPage.tsx`, `DailyProductionBlock.tsx` (`g/bird` default + `kg` toggle, mobile sticky Save bar, outlier sanity modal, `409` duplicate confirmation), `FeedReceivedBlock.tsx` (batch-optional), `EggDispatchBlock.tsx` (optional closed-batch clearance).
  - `pages/reports/` — `ReportsPage.tsx` (lazy tab fetching + on-demand fetch for Excel/PDF exports), `EggsReportTab.tsx`, `FeedReportTab.tsx`, `MortalityReportTab.tsx`, `BatchSummaryStrip.tsx` (exports `BatchPerformanceCard`), `ReportCharts.tsx`, `RecordEditModal.tsx`.
  - `pages/settings/` — `SettingsPage.tsx`, `HousesSettingsTab.tsx`, `BatchesSettingsTab.tsx`, `UsersSettingsTab.tsx`.
  - `pages/farms/FarmsPage.tsx`, `pages/notifications/NotificationsPage.tsx`, `pages/audit-logs/AuditLogsPage.tsx`, `pages/auth/LoginPage.tsx`.
- **Shared Utilities:**
  - `utils/flockMath.ts`: IST `getTodayIsoDate()`, `formatFlockAge()`, `formatPercent()`, `computeBatchPerformanceKpis()`.
  - `utils/reportExports.ts`: Dynamic-import CSV, multi-sheet Excel (`xlsx`), and branded PDF (`jspdf` + `jspdf-autotable`) with formula-injection neutralization and the 11-KPI summary.
