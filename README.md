# AMAN Agrovet V3

Internal poultry business management web application for **AMAN Agrovet**, built for **Laying-Phase Broiler Breeder (Parent Stock)** operations.

> **Current Development Stage:** **Phases 1–5 Complete (Live Operational System)**.
> Authentication, PostgreSQL/Drizzle schema, Houses & Breeder Batches, Employees, App User Access, Attendance, Egg Production, Feed Consumption & Stock (Female/Male + isolated Bags/kg), Sex-Wise Mortality, Live Dashboard, and Audit Logs are live.
> **Remaining:** Phase 6 (Owner-only Monthly Employee Salaries & Salary Payments) and Phase 7 (Reports, CSV Export & Deployment).

## Technology Stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **Backend:** Express, TypeScript, Node.js
- **Database:** Neon PostgreSQL with Drizzle ORM
- **Authentication:** Built-in Username + Passcode (`crypto.scryptSync` + JWT)
- **Version Control:** GitHub
- **Application Roles:** `owner` (Business Owner) and `manager` (Manager / Supervisor)

## Repository Structure

```text
aman-agrovet-v3/
├── frontend/               # React + TypeScript + Vite + Tailwind CSS client
├── backend/                # Express + TypeScript API server & Drizzle ORM
├── docs/                   # Project requirements, architecture, schema, and setup docs
├── implementation_plan.md  # Original product specification
├── .env.example            # Environment variable template
├── .gitignore              # Git ignore rules
├── package.json            # Root npm workspaces configuration
└── README.md               # Project overview
```

## Quick Start

See [docs/SETUP.md](./docs/SETUP.md) for full local setup instructions.

```bash
npm install
npm --workspace=backend run db:migrate
npm --workspace=backend run db:seed
npm run dev:backend   # Starts Express API on http://localhost:4000
npm run dev:frontend  # Starts Vite dev server on http://localhost:5173
```

## Documentation

- [Requirements](./docs/REQUIREMENTS.md)
- [Architecture](./docs/ARCHITECTURE.md)
- [Database Design](./docs/DATABASE.md)
- [Calculations](./docs/CALCULATIONS.md)
- [Implementation Plan](./docs/IMPLEMENTATION_PLAN.md)
- [Local Setup](./docs/SETUP.md)
