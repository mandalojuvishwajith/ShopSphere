# ShopSphere + AutoShield AI + Render + Hosted n8n Deployment Guide

## 1. Architecture Summary

| Service | Root Directory | Runtime | Build Command | Start / Publish |
| --- | --- | --- | --- | --- |
| **ShopSphere PostgreSQL** | — | Render Managed PostgreSQL | — | Managed service (`shopsphere-postgres`) |
| **ShopSphere FastAPI Backend** | `backend` | Python 3.12 | `pip install -r requirements.txt` | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **ShopSphere React Frontend** | `.` | Static Site | `npm ci && npm run build` | Publish `dist` (SPA rewrite `/* -> /index.html`) |
| **AutoShield AI Gateway & UI** | `autoshield-ai` | Node 22+ | `npm ci && npm run build` | `npm start` (`NODE_ENV=production`) + Persistent Disk `/var/data/autoshield` |
| **Hosted n8n** | `n8n_workflows/` | n8n Cloud or hosted n8n | Import 6 JSON workflows | Active production `/webhook/shopsphere/...` endpoints |

### AutoShield Networking & CORS
- AutoShield (`autoshield-ai/server.ts`) serves both its React frontend (`dist/`) and its `/api/*` endpoints from the **same origin** on `process.env.PORT || 3000`.
- ShopSphere FastAPI calls AutoShield (`POST {AUTOSHIELD_URL}/api/gateway/webhook`) **server-to-server** using HMAC-SHA256 (`X-AutoShield-Signature`).
- Therefore, **no cross-origin browser CORS configuration is needed or added to AutoShield**.

---

## 2. Database Backup & PostgreSQL Migration Workflow

Canonical local database: `backend/database/shopsphere.db` (verified clean via `PRAGMA integrity_check` and `PRAGMA foreign_key_check`).

WAL-safe local backups created before migration:
- `backups/backend_shopsphere.backup.db`
- `backups/root_shopsphere.backup.db`

### Migrating `backend/database/shopsphere.db` to Render PostgreSQL

1. Provision the Render PostgreSQL instance and copy its **External Database URL** (temporarily for migration from your workstation) or run from a Render shell using the **Internal Database URL**.
2. Apply the Alembic schema:
   ```powershell
   Set-Location backend
   $env:ENVIRONMENT = "production"
   $env:DATABASE_URL = "postgresql://USER:PASSWORD@HOST:5432/DATABASE"
   $env:JWT_SECRET_KEY = "<32+-char-random-secret>"
   $env:N8N_WEBHOOK_SECRET = "<32+-char-random-secret>"
   $env:CORS_ORIGINS = "https://<your-shopsphere-frontend>.onrender.com"
   python -m alembic upgrade head
   ```
3. Copy existing SQLite rows non-destructively (preserving primary keys and resetting PostgreSQL `SERIAL` sequences via `pg_get_serial_sequence`):
   ```powershell
   python -m scripts.migrate_sqlite_to_postgres "database\shopsphere.db"
   ```
4. Verify table row counts without mutating either database:
   ```powershell
   python -m scripts.migrate_sqlite_to_postgres "database\shopsphere.db" --verify-only
   ```
5. Optionally provision/rotate the production administrator password cleanly:
   ```powershell
   $env:ADMIN_EMAIL = "admin@shopsphere.in"
   $env:ADMIN_PASSWORD = "<strong-production-password>"
   python -m scripts.bootstrap_admin
   ```

---

## 3. AutoShield Persistence on Render

AutoShield uses Node's built-in `node:sqlite` (`DatabaseSync` in `autoshield-ai/server/db/database.ts`), which requires **Node >= 22**.
Because Render's container filesystem is ephemeral across deploys/restarts:
- `autoshield-ai/server/db/database.ts` reads `AUTOSHIELD_DB_PATH` (creating parent folders automatically and enabling WAL mode + `busy_timeout=5000`).
- `render.yaml` mounts a **1 GB Render Persistent Disk** at `/var/data/autoshield` and sets `AUTOSHIELD_DB_PATH=/var/data/autoshield/autoshield.db`.
- Note: Render Persistent Disks require a **paid Starter (or higher) Web Service plan** and single-instance scaling.
- In `NODE_ENV=production`, live `/api/gateway/*` endpoints are locked to `protected` mode (`securityGateway.ts`), and `PATCH /api/config` rejects switching live gateway mode to `vulnerable` or disabling AutoShield unless explicitly permitted with admin authentication.

---

## 4. All Six Hosted n8n Workflows

Import all six workflows from `n8n_workflows/`:

1. `01_order_processing.json` — Webhook path: `shopsphere/order-processing` (calls `/api/n8n/callbacks/notification-log`)
2. `02_payment_processing.json` — Webhook path: `shopsphere/payment-processing` (validates ledger payload)
3. `03_inventory_management.json` — Webhook path: `shopsphere/inventory-management` (calls `/api/n8n/callbacks/inventory-check`)
4. `04_customer_notifications.json` — Webhook path: `shopsphere/customer-notifications` (calls `/api/n8n/callbacks/notification-log`)
5. `05_ai_customer_support.json` — Webhook path: `shopsphere/ai-customer-support` (audits AI guardrail telemetry)
6. `06_order_monitoring.json` — Webhook path: `shopsphere/order-monitoring` (calls `/api/n8n/callbacks/order-monitor`)

### Required Hosted n8n Configuration
1. **Header Auth Credential**: Create an n8n Header Auth credential named e.g. `ShopSphere Webhook Secret` with header `X-ShopSphere-Webhook-Secret` equal to FastAPI's `N8N_WEBHOOK_SECRET`, and attach it to all 6 Webhook nodes.
2. **n8n Variables / Environment Variables** (no `127.0.0.1` fallback remains in the workflow JSONs):
   - `SHOPSPHERE_API_BASE_URL` = `https://<your-shopsphere-backend>.onrender.com`
   - `SHOPSPHERE_N8N_WEBHOOK_SECRET` = `<same 32+ char N8N_WEBHOOK_SECRET>`
3. **Activate all 6 workflows** so n8n exposes **production** `/webhook/shopsphere/...` URLs (never `/webhook-test/...`).
4. Set `N8N_BASE_URL=https://<your-hosted-n8n-origin>` in the ShopSphere FastAPI backend environment.

---

## 5. Required Environment Variables Checklist

### ShopSphere FastAPI Backend (`shopsphere-backend`)
- `ENVIRONMENT=production`
- `DATABASE_URL` (from Render PostgreSQL `connectionString`)
- `JWT_SECRET_KEY` (32+ char random secret)
- `CORS_ORIGINS` (`https://<shopsphere-frontend>.onrender.com`)
- `N8N_BASE_URL` (`https://<hosted-n8n-origin>`, or blank if n8n not yet connected)
- `N8N_WEBHOOK_SECRET` (32+ char random secret matching n8n)
- `N8N_API_KEY` (optional, for workflow count health check)
- `AUTOSHIELD_URL` (`https://<autoshield-service>.onrender.com`, or blank if standalone)
- `AUTOSHIELD_WEBHOOK_SECRET` (must match AutoShield service's `AUTOSHIELD_WEBHOOK_SECRET`)
- `ENABLE_SECURITY_LAB=false`
- `SEED_DATABASE=false`
- `GEMINI_API_KEY` (optional)

### ShopSphere Frontend (`shopsphere-frontend`)
- `VITE_API_BASE_URL=https://<your-shopsphere-backend>.onrender.com`

### AutoShield AI Service (`autoshield-ai`)
- `NODE_ENV=production`
- `AUTOSHIELD_DB_PATH=/var/data/autoshield/autoshield.db`
- `AUTOSHIELD_WEBHOOK_SECRET` (shared secret matching ShopSphere backend)
- `AUTOSHIELD_ADMIN_TOKEN` (protects `/api/config` & `/api/events/reset`)
- `SHOPSPHERE_API_URL=https://<your-shopsphere-backend>.onrender.com`
- `N8N_WEBHOOK_URL=https://<your-hosted-n8n-origin>`
- `GEMINI_API_KEY` (optional)
