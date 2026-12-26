# AMAN Agrovet — Setup & Deployment Guide

## 1. Prerequisites
- **Node.js** `>= 20` and **npm** `>= 10` (npm workspaces)
- Access to a **Neon PostgreSQL** connection string (`DATABASE_URL`)

## 2. Local Installation

```bash
npm install
```

## 3. Environment Variables

Create `.env` at the repository root (or `backend/.env` for backend-only runs) and configure the following variables (never commit `.env` files):

| Variable | Where | Description |
| :--- | :--- | :--- |
| **`DATABASE_URL`** | Backend / Render | Neon PostgreSQL connection string (`postgresql://...?sslmode=require`) |
| **`JWT_SECRET`** | Backend / Render | Cryptographically strong secret (`>= 32` characters required in production) |
| **`JWT_EXPIRES_IN`** | Backend / Render | Token lifetime (default: `7d`) |
| **`CORS_ORIGIN`** | Backend / Render | Comma-separated allowed frontend origins, e.g. `https://aman-agrovet.vercel.app,http://localhost:5173` (no trailing slash; `*` is rejected in production) |
| **`NODE_ENV`** | Backend / Render | `development` locally, `production` on Render |
| **`VITE_API_BASE_URL`** | Frontend / Vercel | Full API base URL **including `/api`**, e.g. `https://aman-agrovet.onrender.com/api` (defaults to `/api` locally via Vite proxy) |

## 4. Database Migrations

Apply forward Drizzle migrations to PostgreSQL:

```bash
npm --workspace=backend run db:migrate
```

*(Never run destructive resets against production Neon.)*

## 5. Local Development

Start the backend API and frontend dev server in separate terminals:

```bash
npm run dev:backend
npm run dev:frontend
```

Verify the API is healthy:

```bash
curl http://localhost:4000/api/health
```

Expected response: `{"status":"ok","service":"aman-agrovet-v3-api",...}`.

## 6. Typecheck & Production Build

```bash
npm --workspace=backend run typecheck && npm --workspace=backend run build
npm --workspace=frontend run typecheck && npm --workspace=frontend run build
```

## 7. Production Deployment (Render + Vercel)

Both production services auto-deploy automatically on every push to `main`:

```bash
git push origin main
```

- **Backend (Render — `https://aman-agrovet.onrender.com`):**
  - Build command: `npm install && npm --workspace=backend run build`
  - Start command: `npm --workspace=backend run start`
  - Health check path: `/api/health`
- **Frontend (Vercel — `https://aman-agrovet.vercel.app`):**
  - Root directory: `frontend` (or workspace build `npm --workspace=frontend run build`)
  - SPA rewrites configured in `frontend/vercel.json` (`/(.*) -> /index.html`)
  - Analytics enabled via `@vercel/analytics`
