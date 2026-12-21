# Operational & Financial Calculations

> **Status:** Operational calculations (Sections 1–4) are **live** in `backend/src/utils/calculations.ts`, `backend/src/controllers/dashboard.controller.ts`, `eggProduction.controller.ts`, `feedConsumption.controller.ts`, `feedStock.controller.ts`, and `mortality.controller.ts`. Section 5 (Salaries & Salary Payments) is scheduled for **Phase 6**.

All operational and financial aggregates are **record-derived** directly from normalized PostgreSQL rows—never stored as manually incremented counters.

## 1. Flock Age & Population Math

- **Flock Age on Date $D$:**
  $$\text{weeks} = \text{starting\_age\_weeks} + \left\lfloor \frac{D - \text{placement\_date}}{7} \right\rfloor, \quad \text{days} = (D - \text{placement\_date}) \bmod 7$$
  Displayed as `Week X + Yd`.

- **Opening Live Females / Males on Date $D$:**
  $$\text{opening\_live\_birds}(D) = \text{initial\_count} - \sum \text{mortality strictly before } D$$
  Computed separately for `female` and `male` birds; same-day mortality does not subtract from opening live birds for date $D$.

## 2. Mortality Percentages

- **Daily / Period Mortality %:**
  $$\text{Daily Mortality \%} = \frac{\text{daily\_deaths}}{\text{opening\_live\_birds}} \times 100$$
  Computed separately for females, males, and total. Displayed as `N/A` when denominator is `0`.

- **Cumulative Mortality %:**
  $$\text{Cumulative Mortality \%} = \frac{\text{cumulative\_deaths}}{\text{initial\_birds}} \times 100$$
  Cumulative mortality is enforced inside `db.transaction(...)` never to exceed `initial_females` or `initial_males`.

## 3. Egg Production Metrics

- **Total Eggs:**
  $$\text{total\_eggs} = \text{hatching\_eggs} + \text{commercial\_eggs} + \text{reject\_eggs}$$

- **Hatching Egg % (HEP):**
  $$\text{HEP \%} = \frac{\text{hatching\_eggs}}{\text{total\_eggs}} \times 100$$

- **Hen-Day Egg Production % (HDEP):**
  $$\text{HDEP \%} = \frac{\text{total\_eggs}}{\text{opening\_live\_females}} \times 100$$

## 4. Feed Consumption & Stock Isolation

- **Total Feed Used (Bags):** `SUM(quantity)` from `feed_consumption_records` where `unit = 'bags'`
- **Total Feed Used (Kilograms):** `SUM(quantity)` from `feed_consumption_records` where `unit = 'kg'`
- **Estimated Remaining Stock (per House & Bird Sex):**
  $$\text{remaining\_bags} = \sum \text{inward\_bags} - \sum \text{used\_bags}, \quad \text{remaining\_kg} = \sum \text{inward\_kg} - \sum \text{used\_kg}$$
- `bags` and `kg` are **never** automatically converted or summed together.

## 5. Salary & Payment Arithmetic (INR ₹ — Phase 6)

- Stored in PostgreSQL as `NUMERIC(12, 2)` and computed using **exact integer-paise arithmetic** ($1\text{ INR} = 100\text{ paise}$).
- **Scope:** Strictly **Monthly Employee Salaries & Salary Payments** (general farm expenses are excluded and managed in **Folio**).
- **Payment Reversal:** Marks a payment `is_reversed = true` with `reversal_reason`, restoring the outstanding salary balance cleanly.
