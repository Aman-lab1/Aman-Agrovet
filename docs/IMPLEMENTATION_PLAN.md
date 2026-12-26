# AMAN Agrovet — Implementation Plan & Status

## Completed Milestones

### Phase 1 — Data Integrity, Core Domain Math & Atomic Daily Production ✅ Complete
- Extracted shared `backend/src/services/inventory.service.ts` as the single source of truth for HE Stock (`LEFT JOIN` supporting `batchId IS NULL` farm-wide dispatches) and Feed Stock (closed-batch isolation + 3-day pre-housing buffer).
- Implemented hen-day `HD %` across multi-day Dashboard ranges and same-day `(batchId, feedDate, birdSex)` aggregation for `g/bird`.
- Pinned IST (`Asia/Kolkata`) date handling, blocked writes to closed batches (while keeping post-close HE dispatches open), enforced housing-date & non-future-date checks, and guarded `updateBatch` against lowering initial birds below cumulative depletion.
- Built atomic `POST /api/daily-production` with `409 Conflict` duplicate-entry protection.

### Phase 2 — Resilient 4G Networking & Supervisor Mobile UX ✅ Complete
- Added 15s `AbortController` timeouts, 2x `GET` retries with backoff, global Offline/Back Online banner (`NetworkStatusBanner`), global `401` session-expiry redirect, and 5-minute in-memory `fetchHouses()` caching.
- Redesigned `+ Add` with tinted mini-cards (Mortality & Culls, Eggs Collected, Feed Given), mobile sticky bottom Save bar, pre-save outlier sanity modal, bold post-save confirmation card, supervisor default house on Dashboard, and Login passcode visibility toggle.

### Phase 3 — Composite Indexes, Query Performance, Dead Code Cleanup & RBAC ✅ Complete
- Added 9 composite B-tree indexes across all 5 operational tables (`backend/src/db/migrations/0003_eminent_stranger.sql`).
- Replaced full-table `mortality_records` scans and $O(N \times M)$ loops with batch-scoped prefix-sum binary search and `Promise.all` parallelization in `dashboard.controller.ts`.
- Pruned all dead legacy frontend/backend files and tightened `requireOwner` on all `PATCH`/`DELETE`/`VOID` routes.

### Phase 4 — Modular Architecture & Lazy Tab Fetching ✅ Complete
- Decomposed `ReportsPage.tsx` (`EggsReportTab`, `FeedReportTab`, `MortalityReportTab`, `BatchSummaryStrip` / `BatchPerformanceCard`), `AddDataPage.tsx` (`DailyProductionBlock`, `FeedReceivedBlock`, `EggDispatchBlock`), and `SettingsPage.tsx` (`HousesSettingsTab`, `BatchesSettingsTab`, `UsersSettingsTab`).
- Implemented lazy per-tab fetching on Reports with on-demand tab loading for multi-sheet Excel and PDF exports.

### Historical Data Imports & Production Deployment ✅ Complete
- Imported closed **`Batch 1`** (`H-01` / `House 1`, 381 daily rows, `2,221,468` HE produced & reconciled in `egg_sales` → `0` remaining).
- Imported active **`Batch 2`** (`H-02` / `House 2`, 140 daily rows `2026-08-03` → `2026-12-20`, `996,987` eggs, `929,154` HE, `10,065 F / 987 M` live, `237,727.93 kg` feed consumed) via idempotent `backend/src/scripts/importBatch2.ts`.
- Deployed live on **Vercel** (`https://aman-agrovet.vercel.app`), **Render** (`https://aman-agrovet.onrender.com`), and **Neon PostgreSQL**.

### Post-Audit Security, CRUD, Pagination & 11-KPI Polish ✅ Complete
- Scoped Reports `All Batches` strictly to active batches with date-range-aware `HE Produced` & `Dispatched`.
- Added Owner-only `Edit` and `Delete` modals (`RecordEditModal` + `ConfirmModal`) backed by transactional `DELETE` endpoints and zero-double-counting DB sums; added `DELETE` to CORS methods.
- Switched `+ Add` feed entry to default **`g/bird`** with auto `kg` + direct `kg` toggle; confirmed batch-optional `Feed Received`.
- Added selectable `15 / 20 / 50` pagination across Reports and Notifications (reset on `[records, pageSize]`).
- Added bottom-mounted green **11-KPI Batch Performance Summary Card** (visible on both specific batches and `All Batches`, plus Excel & PDF exports), locked all 5 raw report `GET /` routes to `requireOwner`, pinned frontend IST dates, applied `sanitizeOptionalText(...)` on UPDATE/VOID handlers, fixed mobile nav `Add` label, and synced `@vercel/analytics`.

---

## Remaining Operational Items

1. **Reconcile Batch 2 Live House 2 Feed Stock & HE Dispatches:** Log historical/opening inward feed deliveries (`Feed Received`) and HE dispatches (`Egg Sell`) for House 2 / Batch 2 so live cold-room HE stock and House 2 feed balance reflect physical on-hand stock.
2. **Create Anil's Manager Account in Settings:** Add `Anil` (`role: manager`, `defaultHouseId: House 2`) via `/settings` → **App User Access**.
3. **Onboard Batch 3 (House 1):** Start `Batch 3` under `H-01` (`House 1`) in `/settings` → **Breeder Batches** once the new flock is housed and begins laying.
