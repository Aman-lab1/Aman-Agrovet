# AMAN Agrovet

A mobile-first, lightweight broiler breeder farm production tracker built for daily operational clarity and owner-level analytics. Strictly focused on **broiler breeder production, feed management, sex-wise depletion, and hatching egg (HE) dispatch tracking**.

## Production Deployment

| Layer | Platform | URL / Details |
| :--- | :--- | :--- |
| **Frontend** | Vercel | `https://aman-agrovet.vercel.app` (React + TypeScript + Vite + Tailwind CSS + `@vercel/analytics`) |
| **Backend API** | Render | `https://aman-agrovet.onrender.com` (Express + TypeScript, `NodeNext` ESM) |
| **Database** | Neon PostgreSQL | Managed PostgreSQL with Drizzle ORM |
| **Health Check** | Render | `GET /api/health` |

## Key Capabilities

- **Role-Based Experience (`owner` & `manager`):**
  - **Supervisors (`manager`):** Distraction-free mobile interface with 3 tabs (**Dashboard**, **Add**, **Alerts**), defaulting to their assigned house (`defaultHouseId`) while allowing house switching when covering another shed.
  - **Owners (`owner`):** Full access to **Reports & Analytics** (charts, paginated tables, owner-only `Edit`/`Delete`, CSV/Excel/PDF exports), **Houses & Batches**, **Settings & Setup**, and append-only **Audit Logs**.
- **Hatching Egg (HE) Priority & 5 Egg Categories:** Tracks `Hatching (HE)`, `Commercial`, `Jumbo`, `Crack`, and `Kacha`, auto-calculating `Total Eggs`, `HE %`, and `HD %` (hen-days).
- **Restricted Layer Feed (`g/bird` → `kg`):** Defaults to `g/bird` entry in `+ Add` with real-time `kg` auto-calculation (`(g/bird × openingLiveBirds) / 1000`), plus a toggle for direct `kg` entry. `Feed Received` is batch-optional so feed deliveries can pre-stage stock for upcoming batches.
- **Zero Double-Counting CRUD:** Live birds, feed stock, and HE cold-room stock are always derived directly from PostgreSQL sums inside ACID transactions—never stored as mutable counters.
- **IST Timezone Consistency:** Pinned to `Asia/Kolkata` on both backend and frontend.

## Documentation

- [docs/APP_BLUEPRINT.md](docs/APP_BLUEPRINT.md) — Product blueprint, user personas, and core domain rules
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System architecture, security/RBAC model, and module layout
- [docs/DATABASE.md](docs/DATABASE.md) — Active PostgreSQL schema, composite indexes, and live Neon state
- [docs/CALCULATIONS.md](docs/CALCULATIONS.md) — Domain formulas and the 11-KPI Batch Performance Summary
- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — Functional and non-functional product requirements
- [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — Completed milestones and remaining operational onboarding
- [docs/SETUP.md](docs/SETUP.md) — Local development, environment variables, migrations, and deployment

## Quick Start

```bash
npm install
npm --workspace=backend run db:migrate
npm run dev:backend
npm run dev:frontend
```

See [docs/SETUP.md](docs/SETUP.md) for full environment variable and deployment instructions.
