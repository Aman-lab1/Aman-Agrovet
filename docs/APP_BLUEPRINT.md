# AMAN Agrovet — Product Blueprint

## 1. Purpose & Real-World Users
A mobile-first, lightweight broiler breeder farm production tracker built for daily operational clarity and owner-level analytics. This application is dedicated strictly to **broiler breeder production, feed tracking, sex-wise depletion, and hatching egg (HE) dispatch management**.

- **House Supervisors / Managers (e.g., Vinod, Anil):**
  - Use the app on mobile phones directly inside poultry houses (often with patchy 4G, bright glare, or limited technical comfort).
  - Need **zero clutter**, large thumb-friendly inputs (`>= 44px`), obvious labels, minimal typing, offline/reconnecting indicators, and immediate visual confirmation that their entry was saved.
  - Default automatically to their assigned house (`defaultHouseId`, e.g., Vinod → `House 1`, Anil → `House 2`) while still being able to switch houses via a dropdown when covering another shed.
- **Owners (Father & Son):**
  - Review daily production health, **Hatching Egg (HE)** stock & dispatches, feed balance (`kg` and `g/bird`), mortality trends, the **11-KPI Batch Performance Summary**, and full lifetime reports of both active and closed batches.
  - Manage houses, batches, user accounts (with default house assignments), owner-only record corrections/deletions, and immutable audit logs.

## 2. Core Domain Rules & Terminology
- **Terminology:** Always use **`Housing Date`**, **`Female` / `Male`**, **`Batch 1` / `Batch 2`**, and **`H-01` / `H-02`**.
- **Hatching Egg (HE) Priority:** Hatching Eggs are the farm's primary business metric. On the Dashboard, Reports, Charts, and Exports, **Hatching Eggs (HE)** always appear **first and most prominently**, visually distinct from Total Eggs.
- **5 Egg Categories (Input → Auto-Calculation):**
  - Supervisor enters: `Hatching (HE)`, `Commercial`, `Jumbo`, `Crack`, and `Kacha`.
  - System auto-calculates:
    - **`Total Eggs`** = sum of all 5 categories.
    - **`Commercial Display`** = `Commercial + Jumbo` (sub-values clearly labeled underneath).
    - **`Reject`** = `Crack + Kacha` (sub-values clearly labeled underneath).
    - **`HE %`** and **`HD %`** (Hen-Day %, using hen-days across multi-day ranges).
  - Soft-voided egg rows (`is_deleted = true`) are excluded from all reads, sums, KPIs, and exports.
- **Depletion (Sex-Wise):**
  - Separate daily inputs for `Female Mortality`, `Female Culls`, `Male Mortality`, and `Male Culls`.
  - Cumulative depletion (`mortality + culls`) is strictly bounded to `<= initial_females` / `<= initial_males` per sex.
- **Flock Age:**
  - Auto-calculated from `Housing Date` and `Starting Age (Weeks)` as `Week X + Yd`.
  - Closed batches freeze their final flock age at `closed_date` (`Week X + Yd (Final)`).
- **Feed (`g/bird` Default Entry with Auto `kg`, Plus Direct `kg` Toggle):**
  - In `DailyProductionBlock.tsx`, feed entry defaults to **`g/bird`** for Female and Male (restricted layer feeding), auto-calculating `kg = (g/bird × openingLiveBirds) / 1000` in real time and saving exact `kg` to PostgreSQL.
  - A segmented toggle (`Enter g/bird` | `Enter kg directly`) allows direct `kg` entry whenever needed.
  - **`Feed Received`** (`FeedReceivedBlock.tsx`) is batch-optional (`batchId` not required) so deliveries can pre-stage stock into a house before a new batch starts.
  - Live house feed stock excludes closed-batch consumption and scopes inward deliveries after the prior closed batch's `closed_date` (with a 3-day pre-housing buffer).
- **Egg Sell / Hatching Egg (HE) Dispatch:**
  - Tracks **Hatching Eggs only** leaving the farm (date, optional house/batch, quantity taken, vehicle/car number, buyer/hatchery party, notes).
  - Running cold-room balance: `HE Produced − HE Dispatched = Remaining HE Stock` (using `LEFT JOIN` on `flock_batches` so farm-wide `batchId IS NULL` dispatches are always subtracted from live stock).
  - Late cold-room dispatches against a closed batch are supported via an optional closed-batch selector in `EggDispatchBlock.tsx`.
- **Zero Double-Counting CRUD:**
  - No mutable live-bird, feed-stock, or HE-stock counter columns exist. Every balance is derived directly from PostgreSQL sums inside ACID transactions.
- **IST Timezone:** Pinned to `Asia/Kolkata` on both backend and frontend.

## 3. Role-Based Experience & Pages
- **Manager / Supervisor View (Strict Minimalism):**
  1. **Dashboard (`/`)**: Live stats updating immediately on submit, with `Today / Last 7 Days / This Month / Cumulative` filters (strictly active batches), expandable house-wise breakdowns, standalone HE card, Com/Jumbo & Crack/Kacha cards, Feed Stock (`kg`), and Flock/Depletion counts.
  2. **Add (`/add`)**: Mobile bottom nav center CTA shows `+` icon with `Add` label underneath (no duplicate `+`). Contains **3 stacked mobile blocks**:
     - Block 1 (Default Open): **Daily Production** (`DailyProductionBlock.tsx` — red-tinted Mortality & Culls card, green-tinted Eggs Collected card, amber-tinted Feed Given `g/bird` card, mobile sticky Save bar, pre-save outlier sanity modal, `409` duplicate guard, bold post-save confirmation card).
     - Block 2 (Collapsed): **Feed Truck Received (kg)** (`FeedReceivedBlock.tsx` — batch-optional restock by House & Sex).
     - Block 3 (Collapsed): **Hatching Eggs Sent Out (HE)** (`EggDispatchBlock.tsx` — live Remaining HE Stock badge + optional closed-batch clearance).
  3. **Notifications (`/notifications`)**: Chronological daily log feed with quick filters (`All`, `Production`, `Feed Received`, `Egg Sell`) and selectable pagination (`15 / 20 / 50`, default `20`).
- **Owner View (Full Analytics & Control):**
  - Everything above, plus:
  4. **Reports & Analytics (`/reports`)**: Unified tabbed page (**Eggs & HE Dispatches**, **Feed**, **Mortality & Culls**) with **House**, **Batch** (`All Batches` strictly scoped to `status = 'active'`; closed batches shown only when explicitly selected), and **Date** filters. Layout order: **Top Summary KPIs → Graphs/Charts → Paginated Data Table (`15 / 20 / 50`, default `20`, Owner-only `Edit`/`Delete`) → bottom-mounted green 11-KPI Batch Performance Summary Card**. Full-dataset **CSV, Excel (`.xlsx`), and branded PDF** exports.
  5. **Houses & Batches (`/houses`)**: House overview + active/closed batch cards with frozen final flock age on closed batches and direct **`View Overall Report`** links.
  6. **Settings & Setup (`/settings`)**: Modular tabs for Houses, Batches, and Users (with `Default House` assignment), plus read-only **Audit Logs (`/audit-logs`)**.

## 4. Visual, Reliability & Engineering Standards
- **Supervisor-Friendly UI:** High-contrast light UI (`#166534` forest green primary accent), clear visual hierarchy, zero `window.alert`/`confirm`/`prompt`, and forgiving inline error messages.
- **4G Resilience & Perceived Speed:** Route-level lazy loading (`React.lazy`), dynamic imports for `xlsx` and `jspdf`, 15s `AbortController` fetch timeouts, automatic `GET` retries (up to 2x with backoff), global Offline/Back Online banner, `401` session-expiry redirect, and in-memory house caching.
- **Security & Data Integrity:** Built-in username + passcode auth (`scryptSync` + 16-byte random salt + `timingSafeEqual`), pinned `HS256` JWT, strict `requireOwner` RBAC on all mutations and all 5 raw historical report `GET /` endpoints, rate limiting (`/auth/login` 10/15m, `/api` 300/m), security headers, optimistic locking (`version` → `409 Conflict`), `sanitizeOptionalText(...)` on UPDATE/VOID handlers, CSV formula-injection neutralization, and append-only `audit_logs`.
