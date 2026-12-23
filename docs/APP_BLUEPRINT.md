# AMAN Agrovet — Ideal Product Blueprint

## 1. Purpose & Real-World Users
A mobile-first, lightweight broiler breeder farm production tracker built for daily operational clarity and owner-level analytics. **Attendance, Employees, and Finance are intentionally excluded** from the active product—this app is purely for production, feed, depletion, and hatching egg dispatch tracking.

- **House Supervisors / Managers (e.g., Vinod, Anil):**
  - Use the app on mobile phones directly inside poultry houses (often with patchy internet, bright glare, or limited technical/English comfort).
  - Need **zero clutter**, large thumb-friendly inputs (`>= 44px`), obvious labels, minimal typing, and immediate visual confirmation that their entry was saved.
  - Default automatically to their assigned house (e.g., Vinod → House 1) while still being able to switch houses via a dropdown if covering another shed.
- **Owners (Father & Son):**
  - Review daily production health, **Hatching Egg (HE)** stock & dispatches, feed balance, mortality trends, and full lifetime reports of both active and closed batches.
  - Manage houses, batches, user accounts (with default house assignments), and audit logs.

## 2. Core Domain Rules & Terminology
- **Terminology:** Always use **`Housing Date`** (never "Placement Date").
- **Hatching Egg (HE) Priority:** Hatching Eggs are the farm's primary business metric. On the Dashboard, Reports, and Graph legends, **Hatching Eggs (HE)** must always appear **first and most prominently**, visually distinct from Total Eggs.
- **5 Egg Categories (Input → Auto-Calculation):**
  - Supervisor enters: `Hatching (HE)`, `Commercial`, `Jumbo`, `Crack`, and `Kacha`.
  - System auto-calculates:
    - **`Total Eggs`** = sum of all 5 categories.
    - **`Commercial Display`** = `Commercial + Jumbo` (always showing the two sub-values clearly labeled underneath, never cramped in ambiguous brackets).
    - **`Reject`** = `Crack + Kacha` (always showing the two sub-values clearly labeled underneath).
    - **`HE %`** and **`HD %`** (Hen-Day %).
- **Depletion (Sex-Wise):**
  - Separate daily inputs for `Female Mortality`, `Female Culls`, `Male Mortality`, and `Male Culls`.
  - Cumulative depletion (`mortality + culls`) must never exceed initial housed birds per sex.
- **Flock Age:**
  - Auto-calculated from `Housing Date` and `Starting Age (Weeks)` as `Week X + Yd`.
- **Feed (Direct `kg` Entry, Calculated `g/bird` Reporting):**
  - Supervisors enter **`Feed Received`** (truck delivery restock) and **`Feed Given`** (daily consumption) directly in **kilograms (`kg`)**, separated by **House** and **Bird Sex (`Female` / `Male`)**.
  - Reports automatically compute **`g/bird`** = `(Feed Given kg × 1000) / Opening Live Birds`.
  - Historical closed batches imported without inward feed logs must never create misleading negative stock deficits on live houses.
- **Egg Sell / Hatching Egg (HE) Dispatch:**
  - Tracks **Hatching Eggs only** leaving the farm (date, optional house/batch, quantity taken, vehicle/car number, buyer/hatchery party, notes).
  - Running cold-room balance: `HE Produced − HE Dispatched = Remaining HE Stock`.
  - Batch closing should preserve full historical data without losing visibility into partial/pending cold-room dispatches.

## 3. Ideal Role-Based Experience & Pages
- **Manager / Supervisor View (Strict Minimalism):**
  1. **Dashboard (`/`)**: Live stats updating immediately on submit, with `Today / Last 7 Days / This Month / Cumulative` filters, expandable house-wise breakdowns (e.g., `Total: 2,000 → House 1: 1,200, House 2: 800`), standalone HE card, clear Com/Jumbo & Crack/Kacha cards, Feed Stock (`kg`), and Flock/Depletion counts.
  2. **`+ Add` (`/add`)**: Prominent single page with **3 stacked mobile blocks**:
     - Block 1 (Default Open): **Daily Production** (Date, auto Flock Age & Live Birds, sex-wise Mortality & Culls, 5 Egg inputs with live Total/HD%/HE% preview, sex-wise Feed Given in `kg`).
     - Block 2 (Collapsed): **Feed Received** (restock truck delivery in `kg` by House & Sex).
     - Block 3 (Collapsed): **Egg Sell / HE Dispatch** (HE taken, vehicle/party, live Remaining HE Stock badge).
  3. **Notifications (`/notifications`)**: Chronological daily log feed with quick filters (`All`, `Production`, `Feed Received`, `Egg Sell`).
- **Owner View (Full Analytics & Control):**
  - Everything above, plus:
  4. **Reports & Analytics (`/reports`)**: Unified tabbed page (**Eggs & HE Dispatches**, **Feed**, **Mortality & Culls**) with **House**, **Batch** (including **Closed Batches** with lifetime summary strip), and **Date** filters; responsive charts (HE always **first** in legends); and **CSV, Excel (`.xlsx`), and branded PDF** downloads.
  5. **Houses & Batches (`/houses`)**: House overview + active/closed batch cards with direct **`View Overall Report`** links.
  6. **Settings & Setup (`/settings`)**: Manage Houses, Batches, Users (with `Default House` assignment), and read-only Activity & Audit Logs.

## 4. Visual, Accessibility & Engineering Standards
- **Supervisor-Friendly UI:** Clean, calm, high-contrast light UI (`#166534` forest green primary accent), clear visual hierarchy, unmistakable labels (no jargon), zero `window.alert`/`confirm`/`prompt`, and forgiving inline error messages.
- **Perceived Speed:** Route-level lazy loading (`React.lazy`), dynamic imports for heavy export libraries (`xlsx`, `jspdf`), branded loader, and layout-matched shimmer skeletons (never blank dead screens).
- **Security & Data Integrity:** Strict backend RBAC (managers blocked from owner endpoints even via direct URL/API calls), rate-limited login, strong salted passcode hashing, pinned JWT verification, strict input validation, CSV formula-injection neutralization, optimistic locking (`version`), and immutable audit logs.
- **Clean Architecture:** Modular controllers/components, single source of truth for formulas (eggs, depletion, `g/bird`, HE/feed stock), and zero dead legacy UI code.
