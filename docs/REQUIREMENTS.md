# AMAN Agrovet — Product Requirements

## 1. Scope
AMAN Agrovet is a focused broiler breeder production tracking application covering:
1. **Daily Production:** 5-category egg collection, sex-wise mortality & culls, and restricted layer feed consumption (`g/bird` → `kg`).
2. **Feed Inventory:** Batch-optional inward feed deliveries (`kg`) and house/sex-wise remaining stock balance.
3. **Hatching Egg (HE) Dispatches:** Outgoing hatchery dispatches, vehicle/buyer tracking, and live cold-room HE stock.
4. **Owner Analytics & Control:** Tabbed reports, interactive charts, 11-KPI Batch Performance Summary, owner-only CRUD corrections/deletions, CSV/Excel/PDF exports, house/batch/user administration, and immutable audit logs.

## 2. Functional Requirements

### Authentication & RBAC
- Built-in **Username + Passcode** sign-in (`scryptSync` + 16-byte salt + `timingSafeEqual`), issuing pinned `HS256` JWTs (`JWT_EXPIRES_IN=7d`).
- **Two roles:**
  - `manager` (House Supervisor): Access to Dashboard (`/`), Add (`/add`), and Notifications (`/notifications`). Defaults to assigned `defaultHouseId` with ability to switch houses if covering another shed.
  - `owner` (Business Owner): Full access including Reports (`/reports`), Houses & Batches (`/houses`), Settings (`/settings`), Audit Logs (`/audit-logs`), and row-level `Edit`/`Delete` on historical records.
- Backend strictly enforces `requireOwner` on all administrative mutations, all record `PATCH`/`DELETE`/`VOID` endpoints, and all 5 raw historical report `GET /` endpoints (`egg-production`, `egg-sales`, `feed-consumption`, `feed-stock`, `mortality`).

### Mobile Data Entry (`/add`)
- Mobile bottom nav center CTA shows `+` icon with `Add` label underneath.
- **Block 1 — Daily Production (`DailyProductionBlock.tsx`):**
  - Atomic single-transaction `POST /api/daily-production` saving mortality/culls, 5-category eggs, and female/male feed together.
  - `409 Conflict` duplicate-entry guard per `(batchId, entryDate)` with explicit inline confirmation (`Save Anyway (Add Extra Entry)`).
  - Pre-save outlier sanity modal (`HE > 110%` of live females or feed `> 350 g/bird`).
  - Feed defaults to **`g/bird`** with auto-calculated `kg` badge and a toggle for **`Enter kg directly`**.
  - Mobile sticky bottom Save bar (`HE · Feed · Mort`) + bold post-save green confirmation card with **View on Dashboard** CTA.
- **Block 2 — Feed Truck Received (`FeedReceivedBlock.tsx`):** House + Sex + `kg` inward delivery; **batch-optional** so stock can be pre-staged before a new batch starts.
- **Block 3 — Hatching Eggs Sent Out (`EggDispatchBlock.tsx`):** Live Remaining HE Stock badge, synced house default, plus optional closed-batch selector for late cold-room clearance.

### Reports, Pagination & Exports (`/reports`)
- `All Batches` default views (`Today`, `Last 7 Days`, `This Month`, `Cumulative`, `Custom Range`) strictly filter to **`status = 'active'` batches**, including `HE Produced` and `Dispatched` sub-labels.
- Closed batches appear only when explicitly selected via `/houses` (`View Overall Report`) or the Batch dropdown.
- **Layout Order:**
  1. Top summary KPI cards
  2. Graphs / Charts (HE always first in legends; same-day bird deduplication)
  3. Paginated Data Table (`Show: 15 | 20 | 50`, default `20`, `Prev`/`Next`, `"Showing X–Y of Z"`, resets to Page 1 on `[records, pageSize]`) with Owner-only `Edit` and `Delete` actions
  4. Bottom-mounted green **11-KPI Batch Performance Summary Card** (visible on both specific batches and `All Batches` active scope)
- **Exports:** CSV, multi-sheet Excel (`.xlsx`), and branded PDF export **all filtered rows** (not just the current page). PDF export lazily fetches feed data before generating the Eggs PDF; Excel and PDF both include the 11-KPI Batch Performance Summary.

### Notifications (`/notifications`)
- Chronological feed of Daily Production, Feed Received, and HE Dispatches with type/house filters and selectable pagination (`15 / 20 / 50`, default `20`).

## 3. Non-Functional Requirements
- **IST Date Pinning:** Both backend (`calculations.ts`) and frontend (`flockMath.ts`) pin calendar dates to `Asia/Kolkata`.
- **Weak 4G Resilience:** 15-second `AbortController` fetch timeout, automatic 2x `GET` retry with backoff, global Offline/Back Online banner, `401` auto-redirect to `/login`, and in-memory house caching.
- **Data Integrity:** Optimistic locking (`version` → `409 Conflict`), ACID transactions paired with append-only `audit_logs`, `sanitizeOptionalText(...)` on `CREATE`/`UPDATE`/`VOID`, CSV formula-injection neutralization, and rate limiting (`/auth/login` 10/15m, `/api` 300/m).
