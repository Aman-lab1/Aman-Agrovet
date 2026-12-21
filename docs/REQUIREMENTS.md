# Business Requirements

> **Status:** Phases 1–5 implemented against Neon PostgreSQL. Phase 6 (Monthly Salaries & Salary Payments) and Phase 7 (Reports & CSV Export) are pending.

## 1. Operational Scope

AMAN Agrovet V3 centralizes daily farm operations and staff payroll for **Laying-Phase Broiler Breeder (Parent Stock)** houses.

### Confirmed Architecture & Domain Rules

1. **PostgreSQL Backend:** Neon PostgreSQL with Drizzle ORM for type-safe queries, ACID transactions, and reproducible migrations.
2. **Authentication & RBAC:** Built-in **Username + Passcode** authentication (`crypto.scryptSync` + random salt + JWT) backed by the PostgreSQL `users` table.
3. **Two Application Roles:**
   - **Business Owner (`owner`):** Full access across all houses, batches, employees, salaries, salary payments, reports, user access management, and immutable audit logs.
   - **Manager / Supervisor (`manager`):** Cross-house operational access (Attendance, Egg Production, Feed Used & Inward Stock, Female/Male Mortality, and read-only Houses & Batches overview). Zero backend or UI access to Employees, Salaries, Finance, Settings & Setup, or Activity & Audit Logs.
4. **Unified Houses & Breeder Batches:**
   - Top-level **Houses** entity (`houses` table, e.g., `House 1`, `House 2`) with `primary_supervisor_name` for ownership clarity, while allowing cross-house logging for leave coverage.
   - **Flock Batches** (`flock_batches`) belong directly to a `house_id`, capturing required **Starting Bird Age (Weeks)** at placement and computing ongoing biological flock age (`Week X + Yd`).
   - Strict **Female / Male** terminology everywhere (no `Hens` / `Roosters`, no `Breed Strain`, no separate `Farms` layer).
5. **Strict Feed Unit & Sex Isolation:** Feed consumption and inward stock entries record `bird_sex` (`female` | `male`) and either `bags` or `kg`, always aggregated and reported separately—never automatically converted or combined.
6. **Attendance:** Daily attendance enforces `present`, `half_day`, `absent`, and `leave` statuses with one record per employee per date. Managers can mark and correct attendance without ever seeing `monthly_salary`.
7. **Financial Scope & Safety (INR ₹):**
   - General farm/cashbook expenses are **excluded** from AMAN Agrovet V3 (handled externally in **Folio**).
   - Phase 6 Finance is scoped strictly to **Owner-only Monthly Employee Salaries & Salary Payments** in INR (`₹`) using `NUMERIC(12, 2)` / exact integer-paise arithmetic, voiding, and payment reversals.
   - Employees and Houses with historical records are soft-deactivated (and Houses can be reactivated), never silently hard-deleted.
8. **UI Safety:** All destructive or correction actions use custom in-app confirmation modals (`ConfirmModal` / `PasscodeResetModal`)—zero browser `alert`/`confirm`/`prompt` popups.

## 2. Nine Application Modules

1. **Dashboard (`/`):** Live PostgreSQL aggregates (`Today`, `Last 7 Days`, `This Month`, `Cumulative`) with House filter, overall + house-wise breakdowns, and Owner-only Phase 6 salary status card. *(Live — Phase 5)*
2. **Attendance (`/attendance`):** Date picker, House filter, single-tap daily marking (`Present`, `Half-Day`, `Absent`, `Leave`), correction reason modal, and optimistic concurrency. *(Live — Phase 5)*
3. **Egg Production (`/egg-production`):** Daily egg collection split into `hatching_eggs`, `commercial_eggs`, and `reject_eggs`, live `Total`, `HEP %`, and `HDEP %`, correction reason edits, and soft-voiding. *(Live — Phase 5)*
4. **Feed & Mortality (`/feed-mortality`):**
   - **Daily Feed Used** & **Add Feed Stock (Inward)** with `Female`/`Male` selector, isolated `bags` vs `kg`, and live **Estimated Remaining Feed Stock** per House & Bird Sex. *(Live — Phase 5)*
   - **Mortality** tracking `females_count` and `males_count` with cumulative population bounds (`<= initial_females` / `initial_males`). *(Live — Phase 5)*
5. **Houses & Batches (`/farms`):** Live overview of houses, primary assigned supervisors, active batches, `Week X + Yd` flock age, and Female/Male populations (read-only for Managers). *(Live — Phase 4)*
6. **Employees (`/employees`, *Owner-Only*):** Searchable employee roster, Add/Edit/Soft-Deactivate with `ConfirmModal`, and monthly INR salary management. *(Live — Phase 4)*
7. **Finance (`/finance`, *Owner-Only*):** Attendance-assisted Monthly Employee Salaries and Salary Payments (`Phase 6 Pending`; general expenses handled in Folio). *(Planned — Phase 6)*
8. **Reports & Analytics (`/reports`):** Date-range presets (`Daily`, `Weekly`, `Monthly`, `Custom`, `Cumulative`) and House selector with reconciled CSV export. *(Planned — Phase 7)*
9. **Activity & Audit Logs (`/audit-logs`, *Owner-Only*):** Append-only, filterable timeline with human-readable business labels, before/after diffs, and reasons. *(Live — Phase 4/5)*
10. **Settings & Setup (`/settings`, *Owner-Only*):** Control engine for Houses (add/edit/deactivate/reactivate), Breeder Batches, and App User Access (with optional auto-add to Employee Roster). *(Live — Phase 4/5)*
