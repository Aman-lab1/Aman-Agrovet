# System Architecture

> **Current State (Phase 5 Complete):** Full-stack React + Express + Drizzle ORM + Neon PostgreSQL system with Username + Passcode JWT authentication, strict server-side RBAC, ACID audit logging, and live operational modules.

## 1. High-Level Architecture

```text
Browser Client (React + TypeScript + Tailwind CSS)
  │
  │  HTTPS JSON API + Authorization: Bearer <JWT>
  ▼
Express API Server (Node.js + TypeScript)
  ├── Auth & RBAC Middleware: JWT verification -> PostgreSQL users active/role check (requireAuth, requireOwner)
  ├── Domain Controllers & Calculations: Flock age, opening live birds, isolated feed stock/used, mortality bounds, optimistic locks (version -> 409)
  └── Drizzle ORM: Parameterized SQL + ACID db.transaction(...) pairing every mutation with audit_logs
  │
  │  PostgreSQL Wire Protocol (pg Pool)
  ▼
Neon PostgreSQL Database
```

## 2. Frontend Architecture (`frontend/`)

- **Framework:** React + TypeScript bundled with Vite.
- **Styling:** Tailwind CSS configured with the **Utilitarian Precision Agro-Operations** light theme (`#F8FAFC` canvas, `#FFFFFF` surface, `#0F172A` foreground, `#166534` primary accent) and typography (`Plus Jakarta Sans`, `Public Sans`, `JetBrains Mono` with `tabular-nums`).
- **Authentication:** `AuthContext.tsx` stores the signed JWT in `localStorage`, verifies sessions via `GET /api/auth/me`, and attaches `Authorization: Bearer <token>` in `apiClient.ts`.
- **Responsive Shell:** Desktop `248px` left sidebar + `56px` top bar; Mobile `52px` top header + `60px` bottom navigation bar + "More" drawer (`44x44px` minimum touch targets).
- **In-App Modals:** `ConfirmModal.tsx` and `PasscodeResetModal.tsx` handle all confirmations, correction reasons, and passcode resets without native browser popups.

## 3. Backend Architecture (`backend/`)

- **Runtime & Framework:** Node.js + Express + TypeScript (`NodeNext` ESM).
- **Authentication & Passcode Security:** Passcodes are hashed using Node's `crypto.scryptSync` with a 16-byte random salt and verified with `crypto.timingSafeEqual`.
- **RBAC Enforcement:**
  - Every `/api/*` route except `/api/health` and `/api/auth/login` enforces `requireAuth`.
  - Owner-only endpoints (`/api/employees`, `/api/users`, `/api/audit-logs`, and write/deactivate/reactivate/close mutations on `/api/houses` and `/api/batches`) enforce `requireOwner` (`403 Forbidden` for `manager`).
  - `/api/attendance/roster` strictly omits `monthlySalary` so Managers never receive salary data.
- **Concurrency & Audit Integrity:** All mutations execute inside `db.transaction(...)`, check `version` (`409 Conflict` on stale updates), and write an append-only `audit_logs` record.
