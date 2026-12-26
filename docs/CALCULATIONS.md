# AMAN Agrovet — Domain Calculations & Formulas

All calculations are zero-division safe (returning `N/A` or `0` instead of `NaN` or `Infinity`), exclude soft-voided egg records (`is_deleted = true`), and use **Indian Standard Time (`Asia/Kolkata`)** calendar dates (`YYYY-MM-DD`).

---

## 1. Flock Age & Live Bird Counts

- **Flock Age:**
  $$\text{diffDays} = \max(0,\ \lfloor (\text{targetDate} - \text{housingDate}) / 86400000 \rfloor)$$
  $$\text{weeks} = \text{startingAgeWeeks} + \lfloor \text{diffDays} / 7 \rfloor, \quad \text{days} = \text{diffDays} \bmod 7$$
  - Displayed as `Week X + Yd`.
  - For `closed` batches, `targetDate` freezes at `closed_date` and renders as `Week X + Yd (Final)`.
- **Opening Live Birds on Date $D$ (Per Sex):**
  $$\text{Opening Live Females}(D) = \max\Big(0,\ \text{initial\_females} - \sum_{m.\text{date} < D} (m.\text{females\_count} + m.\text{female\_culls})\Big)$$
  $$\text{Opening Live Males}(D) = \max\Big(0,\ \text{initial\_males} - \sum_{m.\text{date} < D} (m.\text{males\_count} + m.\text{male\_culls})\Big)$$
- **Current Live Birds (Up to End Date):**
  - Derived directly from `initial_females - SUM(females_count + female_culls)` and `initial_males - SUM(males_count + male_culls)` (zero mutable counters).
  - Cumulative depletion is strictly bounded to `<= initial_females` / `<= initial_males` on create and update, and `updateBatch` prevents lowering initial counts below recorded depletion.
- **Male : Female Ratio:** `1 : (liveFemales / liveMales).toFixed(1)` (or `N/A` if `liveMales <= 0`).

---

## 2. Egg Production, `HE %`, `HD %`, and Cold-Room HE Stock

- **5 Egg Categories → Derived Totals:**
  $$\text{Commercial Display} = \text{Commercial} + \text{Jumbo}$$
  $$\text{Reject} = \text{Crack} + \text{Kacha}$$
  $$\text{Total Eggs} = \text{Hatching (HE)} + \text{Commercial} + \text{Jumbo} + \text{Crack} + \text{Kacha}$$
- **Hatching Egg % (`HE %`):**
  $$\text{HE \%} = \frac{\text{Hatching (HE)}}{\text{Total Eggs}} \times 100$$
- **Hen-Day % (`HD %`):**
  - **Single Day:** $\frac{\text{Total Eggs}(D)}{\text{Opening Live Females}(D)} \times 100$.
  - **Multi-Day Dashboard Ranges (`Last 7 Days`, `This Month`, `Cumulative`):** Uses **Hen-Days** (sum of daily opening live females across each distinct recorded collection date in the range, deduplicated by `(batchId, date)`):
    $$\text{HD \%} = \frac{\sum \text{Total Eggs}}{\sum_{\text{distinct }(b, D)} \text{Opening Live Females}(b, D)} \times 100$$
- **Remaining HE Stock (Cold-Room Balance):**
  $$\text{Remaining HE Stock} = \text{HE Produced} - \text{HE Dispatched}$$
  - **Live Mode (`All Batches`):** Produced HE sums active batches (`is_deleted = false AND status = 'active'`). Dispatched HE uses a `LEFT JOIN` on `flock_batches` with `(batch_id IS NULL OR status = 'active')`, so farm-wide dispatches (`batch_id IS NULL`) are always subtracted while closed-batch dispatches are excluded.
  - **Batch-Scoped Mode (`?batchId=<id>`):** Lifetime `HE Produced − HE Dispatched` for that batch regardless of status.
  - **Period KPIs (`periodHeProduced`, `periodHeDispatched`):** Obey both the active batch scope and the selected `startDate` / `endDate`.

---

## 3. Feed Conversion (`g/bird` ↔ `kg`) & Live Feed Stock

- **Supervisor `g/bird` Entry → Auto `kg` (`DailyProductionBlock.tsx`):**
  $$\text{Female Feed (kg)} = \frac{\text{femaleGrams} \times \text{Opening Live Females}}{1000}, \quad \text{Male Feed (kg)} = \frac{\text{maleGrams} \times \text{Opening Live Males}}{1000}$$
- **Daily `g/bird` Reporting (`feedConsumption.controller.ts`, `ReportsPage.tsx`, `ReportCharts.tsx`):**
  - Same-day entries are aggregated per `(batchId, feedDate, birdSex)`, and `openingLiveBirds` is deduplicated per `(batchId, feedDate)` before summing bird-days:
    $$\text{g/bird} = \frac{\text{Feed Given (kg)} \times 1000}{\text{Opening Live Birds}}$$
- **Remaining Feed Stock (`kg`) per House & Sex (`inventory.service.ts`):**
  $$\text{Remaining Feed (kg)} = \text{Inward Feed (kg)} - \text{Consumed Feed (kg)}$$
  - Live mode excludes `status = 'closed'` consumption and scopes inward deliveries strictly after the house's latest closed batch `closed_date` (allowing up to a 3-day pre-housing buffer `PRE_HOUSING_FEED_BUFFER_DAYS = 3`).

---

## 4. The 11-KPI Batch Performance Summary (`computeBatchPerformanceKpis`)

Displayed in the bottom green-tinted `BatchPerformanceCard` on Reports (for both specific batches and `All Batches` active scope) and included in Excel (`Summary` sheet) and PDF exports. All divisions return `N/A` when the denominator is `<= 0`.

| # | KPI Label | Formula |
| :-: | :--- | :--- |
| 1 | **Total Female Feed (Kg)** | $\sum \text{Female Feed Consumed (kg)}$ |
| 2 | **Total Male Feed (Kg)** | $\sum \text{Male Feed Consumed (kg)}$ |
| 3 | **Total Feed (Kg)** | $\text{Total Female Feed (kg)} + \text{Total Male Feed (kg)}$ |
| 4 | **Total Feed (Kg) / Henhoused** | $\text{Total Feed (kg)} \;/\; \text{initial\_housed\_females}$ |
| 5 | **Total Eggs / Female** | $\text{Total Eggs} \;/\; \text{initial\_housed\_females}$ |
| 6 | **Hatching Eggs / Female** | $\text{Total HE} \;/\; \text{initial\_housed\_females}$ |
| 7 | **Hatching Egg %** | $(\text{Total HE} \;/\; \text{Total Eggs}) \times 100$ |
| 8 | **Chicks / Female** | $\text{Total Chicks} \;/\; \text{initial\_housed\_females}$ *(returns `N/A` when chicks are not tracked)* |
| 9 | **Feed (g) / HHE** | $(\text{Total Feed (kg)} \times 1000) \;/\; \text{Total Eggs}$ |
| 10 | **Feed (g) / HHHE** | $(\text{Total Feed (kg)} \times 1000) \;/\; \text{Total HE}$ |
| 11 | **Feed (g) / Chick** | $(\text{Total Feed (kg)} \times 1000) \;/\; \text{Total Chicks}$ *(returns `N/A` when chicks are not tracked)* |
