# AMAN Agrovet — Database Schema & Live State

## 1. Engine & ORM
- **Database:** Neon PostgreSQL
- **ORM & Migrations:** Drizzle ORM (`backend/src/db/schema/`, migrations in `backend/src/db/migrations/`)
- **Design Principle (Zero Double-Counting):** Live bird counts, remaining feed stock, and remaining HE stock are **never** stored as mutable counter columns. Every balance is derived directly from PostgreSQL sums inside ACID transactions.
- **Concurrency & Auditability:** Operational tables include an integer `version` column for optimistic locking (`409 Conflict` on concurrent edits), and every mutation writes to the append-only `audit_logs` table inside the same transaction.

## 2. Active Core Tables

| Table | Purpose | Key Columns & Constraints |
| :--- | :--- | :--- |
| **`users`** | App authentication & roles | `id`, `username` (unique), `full_name`, `passcode_hash` (`scryptSync`), `role` (`owner` \| `manager`), `default_house_id` (FK → `houses`), `is_active` |
| **`houses`** | Poultry sheds | `id`, `house_code` (unique, e.g. `H-01`), `house_name`, `primary_supervisor_name`, `is_active`, `notes`, `version` |
| **`flock_batches`** | Breeder batches per house | `id`, `house_id` (FK → `houses`), `batch_code` (unique per house), `placement_date` (UI label: **Housing Date**), `starting_age_weeks`, `initial_females`, `initial_males`, `status` (`active` \| `depleted` \| `closed`), `closed_date`, `version` |
| **`egg_production_records`** | Daily 5-category egg logs | `id`, `house_id`, `batch_id`, `collection_date`, `hatching_eggs`, `commercial_eggs`, `jumbo_eggs`, `crack_eggs`, `kacha_eggs`, `reject_eggs`, `is_deleted` (soft-void), `notes`, `version`, `created_by`, `updated_by` |
| **`egg_sales`** | Hatching Egg (HE) dispatches | `id`, `sale_date`, `house_id` (nullable), `batch_id` (nullable), `quantity` (`CHECK > 0`), `vehicle_number`, `buyer_party`, `notes`, `version`, `created_by` |
| **`feed_consumption_records`** | Daily feed given (`kg`) by sex | `id`, `house_id`, `batch_id`, `feed_date`, `bird_sex` (`female` \| `male`), `feed_type`, `quantity_kg`, `unit`, `notes`, `version`, `created_by`, `updated_by` |
| **`feed_stock_entries`** | Inward feed deliveries (`kg`) | `id`, `entry_date`, `house_id`, `bird_sex` (`female` \| `male`), `feed_type`, `quantity_kg`, `unit`, `notes`, `version`, `created_by`, `updated_by` *(batch-optional / house-scoped)* |
| **`mortality_records`** | Daily sex-wise mortality & culls | `id`, `house_id`, `batch_id`, `mortality_date`, `females_count`, `males_count`, `female_culls`, `male_culls`, `reason_category`, `notes`, `version`, `created_by`, `updated_by` |
| **`audit_logs`** | Append-only change history | `id`, `actor_user_id`, `actor_username`, `actor_name`, `action` (`CREATE` \| `UPDATE` \| `DELETE` \| `VOID`), `entity_type`, `entity_id`, `summary_text`, `previous_values` (jsonb), `updated_values` (jsonb), `reason`, `created_at` |

## 3. Composite Indexes (`0003_eminent_stranger.sql`)

All hot operational queries are backed by composite B-tree indexes:
- `egg_production_records`: `(batch_id, collection_date)` and `(house_id, collection_date)`
- `egg_sales`: `(batch_id, sale_date)` and `(house_id, sale_date)`
- `feed_consumption_records`: `(batch_id, feed_date, bird_sex)` and `(house_id, feed_date)`
- `feed_stock_entries`: `(house_id, entry_date)`
- `mortality_records`: `(batch_id, mortality_date)` and `(house_id, mortality_date)`

## 4. Current Live Neon PostgreSQL State

### `H-01` / `Batch 1` (Closed Historical Batch)
- **House:** `H-01` · `House 1` · Supervisor: `Vinod`
- **Batch:** `Batch 1` · `status = 'closed'` · Housing Date: `2025-10-27` (Start Week `25`) · Closed Date: `2026-11-11`
- **Initial Housed Birds:** `10,275` Females / `980` Males
- **Production & Reconciliation:** `381` daily records · **`2,221,468` HE produced** · **`2,221,468` HE dispatched** (historical bulk reconciliation row in `egg_sales`) · **`0` remaining HE stock**

### `H-02` / `Batch 2` (Active Batch)
- **House:** `H-02` · `House 2` · Supervisor: `Anil`
- **Batch:** `Batch 2` · `status = 'active'` · Housing Date: `2026-08-03` (Week `25`, Day `1`) · Closed Date: `null`
- **Initial Housed Birds:** `10,500` Females / `1,040` Males
- **Imported Daily Records:** `140` dates (`2026-08-03` → `2026-12-20`) via `backend/src/scripts/importBatch2.ts`
- **Live Birds (after 140 days):** **`10,065` Females** / **`987` Males** (`435` Female mortality, `53` Male mortality, `0` culls)
- **Eggs Produced:** **`996,987` Total Eggs** — **`929,154` HE (`93.20%`)**, `30,085` Commercial, `14,090` Jumbo, `10,288` Crack, `13,370` Kacha
- **Feed Consumed:** **`237,727.93 kg` Total** (`219,383.38 kg` Female + `18,344.55 kg` Male)
