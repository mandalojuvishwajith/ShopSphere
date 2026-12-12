# ShopSphere India — E-Commerce, n8n Automation & AutoShield

## 1. Overview

- **Frontend**: React, TypeScript, Vite, Tailwind CSS and Three.js.
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0 and Pydantic v2.
- **Local database**: SQLite.
- **Production database**: Persistent external MySQL with `utf8mb4`.
- **Automation**: Optional configurable n8n integration and six exported workflows.
- **Security lab**: Isolated AutoShield demonstrations; production configuration rejects enabling it.

The API keeps the existing `/api/...` routes and application models. Production deployment does not create schema, seed demo data, or depend on local n8n.

## 2. Installation and local development

```powershell
npm.cmd install
python -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
```

The local start script runs the backend with `backend\` as its working directory. Thus `DATABASE_URL=sqlite:///./database/shopsphere.db` uses `backend\database\shopsphere.db`. If `DATABASE_URL` is omitted, the fallback is the repository-level `database\shopsphere.db`. Keep the existing `.env` and database file when upgrading; do not copy the example over an existing configuration.

Local SQLite schema creation and development seeding remain available on app startup. No demo customer or admin account is created unless its email and password are explicitly configured. Existing local records are not overwritten.

To start all local services:

```powershell
.\scripts\start_all.ps1
```

To run only FastAPI:

```powershell
.\scripts\start_backend.ps1
```

## 3. Environment variables

`backend\.env.example` contains placeholders only. Generate random secrets (for example, `python -c "import secrets; print(secrets.token_urlsafe(32))"`); do not reuse the example or local secrets in production.

| Variable | Purpose |
| --- | --- |
| `ENVIRONMENT` | `development`, `test`, or `production`; Vercel deployments must use `production`. |
| `DATABASE_URL` | Local SQLite URL or production persistent MySQL URL. Required in production. |
| `JWT_SECRET_KEY` | HS256 signing key; production requires at least 32 characters. |
| `CORS_ORIGINS` | Comma-separated frontend origins; production requires HTTPS origins. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used only by explicit admin provisioning/rotation or development seed configuration. |
| `N8N_BASE_URL` | Local n8n URL in development; production HTTPS URL or blank to disable outbound calls. |
| `N8N_WEBHOOK_SECRET` | Shared secret; production requires at least 32 characters. Used to authenticate callbacks and sign outgoing requests. |
| `GEMINI_API_KEY` | Optional backend-only Gemini key. Never expose it through `VITE_` frontend variables. |
| `ENABLE_SECURITY_LAB` | Local-only security lab switch; must be `false` in production. |
| `N8N_API_KEY` | Optional n8n API access key used for admin workflow inspection. |
| `SEED_DATABASE` | Defaults to enabled outside production; set `false` in production. Production seeding is a manual one-off operation only. |
| `DEMO_CUSTOMER_EMAIL`, `DEMO_CUSTOMER_PASSWORD` | Optional local-only test/demo account; both must be set to create it. |
| `ADMIN_NAME`, `ADMIN_PHONE` | Display/contact fields for explicit admin provisioning. |
| `LAB_VULNERABLE_SECRET`, `LAB_SECURED_HMAC_SECRET` | Local demonstration settings only. |

Production configuration fails at import when persistent MySQL, JWT, webhook, CORS or security-lab settings are unsafe or missing. No production SQLite fallback is used.

## 4. Database and migration

### Local databases found in this checkout

There are two distinct local databases:

- `backend\database\shopsphere.db` (selected by the current local `.env` when launched through the backend script).
- `database\shopsphere.db` (the repository-level fallback).

Both have the same model tables but contain different data and conflicting primary keys. Do not merge them into one MySQL database: the migration intentionally refuses conflicting records rather than silently changing IDs or overwriting data. Select the canonical source after confirming the `DATABASE_URL` used by the existing environment. `backend\tests\test_shopsphere.db` is a test artifact, not a migration source.

### Cloud MySQL setup, Alembic migrations, backup, and rollback

1. Provision a persistent MySQL 8.0.16+ database with `utf8mb4`. Create the database and a least-privilege application user; allow network access from Vercel as required by the provider. `backend\requirements.txt` includes `PyMySQL`, `cryptography` (required for MySQL 8 `caching_sha2_password` authentication), and `alembic`.
2. Create a **WAL-safe** SQLite backup before touching anything (`backend\database\shopsphere.db` uses WAL mode, so a raw single-file copy without `-wal` would miss committed transactions):

   ```powershell
   python -c "import sqlite3; src = sqlite3.connect('backend/database/shopsphere.db'); dst = sqlite3.connect('backend/database/shopsphere.backup.db'); src.backup(dst); dst.close(); src.close()"
   ```

3. Configure `ENVIRONMENT=production`, the MySQL `DATABASE_URL`, and required production secrets, then apply and verify the Alembic schema migration against MySQL:

   ```powershell
   Set-Location backend
   $env:ENVIRONMENT = "production"
   $env:DATABASE_URL = "mysql://USER:PASSWORD@HOST:3306/DATABASE"
   python -m alembic upgrade head
   python -m alembic check
   ```

4. Run the non-destructive data migration from the canonical backed-up SQLite snapshot into MySQL:

   ```powershell
   python -m scripts.migrate_sqlite_to_mysql "database\shopsphere.backup.db"
   ```

   Special URL characters in credentials must be URL-encoded. Keep the actual URL in a protected environment, never source control or shared logs.

5. Verify the migration without writes:

   ```powershell
   python -m scripts.migrate_sqlite_to_mysql "database\shopsphere.backup.db" --verify-only
   ```

   Check every reported table count and the application health endpoint before directing production traffic.

6. **Rollback instructions**:
   - Application rollback: Keep the SQLite backup (`shopsphere.backup.db`) and re-point `DATABASE_URL` or roll back the Vercel deployment release.
   - Schema rollback (only if rolling back an empty/pre-cutover MySQL schema): `python -m alembic downgrade base` (or take a MySQL `mysqldump` snapshot before any cutover and restore from snapshot).

The script opens the SQLite source in read-only mode (including data visible through an existing WAL), imports mapped model tables in foreign-key order, preserves primary keys, and supports safe reruns by skipping identical rows. It creates only missing tables; it never drops, truncates, or overwrites data. Unmodeled source tables, foreign-key violations, schema mismatches, conflicting primary keys, and unique-key conflicts stop the process. It cannot safely merge the two conflicting local database files.

The migration preserves the current table names, relationships, constraints and types. JSON model columns map to MySQL JSON; INR values remain integer columns; timestamps use `DATETIME(6)` to preserve microseconds; status values remain strings. Use MySQL 8.0.16 or later for check-constraint support. MySQL `DateTime` does not retain timezone metadata, so application timestamps are stored as UTC values without a timezone marker. The migration refuses pre-existing target timestamp columns without microsecond precision rather than changing them automatically.

Production app startup performs no `create_all()` or seed operation. For an explicit one-off production catalog seed, configure `SEED_DATABASE=true` and run `python -m app.services.seed` after migration; production seed mode does not create demo users, orders, or reviews. To explicitly provision or rotate an administrator, set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD`, then run `python -m scripts.bootstrap_admin`. Existing admins require the deliberate `--reset-existing` flag to rotate a password. Rotate credentials for any local/demo accounts carried into production before opening public traffic.

## 5. Vercel deployment (Frontend + Backend)

### Frontend Vercel project (Repository Root `.`)

The repository root includes:

- `vercel.json`, configured for Vite (`npm run build`, `dist` output) with SPA client-side route rewrites (`/(.*) -> /index.html`) so direct navigation to routes like `/catalog`, `/admin/login`, and `/product/...` does not 404.
- `.env.example`, documenting `VITE_API_BASE_URL` (leave empty for local Vite proxy; set to the deployed backend HTTPS origin `https://<backend-project>.vercel.app` in Vercel Frontend **Production** environment variables).

### Backend Vercel project (Root Directory: `backend`)

Create a separate Vercel project and set **Root Directory** to `backend`. The backend project includes:

- `api/index.py`, which imports the existing `app.main:app` FastAPI application.
- `vercel.json`, which rewrites incoming requests to that handler and sets a 60-second function duration.
- `requirements.txt`, including `PyMySQL`, `cryptography`, and `alembic`.

The 60-second duration accommodates current synchronous checkout automation calls; the selected Vercel plan must allow that duration. If it does not, reduce it only after shortening or redesigning the synchronous n8n work.

Set these **Production** Vercel environment variables:

| Name | Production value |
| --- | --- |
| `ENVIRONMENT` | `production` |
| `DATABASE_URL` | Persistent MySQL URL (`mysql://...` or `mysql+pymysql://...`), never SQLite |
| `JWT_SECRET_KEY` | Unique random value, 32+ characters |
| `CORS_ORIGINS` | HTTPS storefront origin(s), comma-separated |
| `N8N_WEBHOOK_SECRET` | Unique random value, 32+ characters |
| `ENABLE_SECURITY_LAB` | `false` |
| `N8N_BASE_URL` | Optional reachable HTTPS n8n URL; blank disables outbound automation |
| `N8N_API_KEY` | Optional n8n API key when admin workflow inspection is enabled |
| `GEMINI_API_KEY` | Optional backend-only key |
| `SEED_DATABASE` | `false` for normal deployments |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Only needed for explicit admin provisioning/rotation; not used for startup seeding |

Do not deploy until the MySQL schema/data migration is verified. Platform-managed variables must be used for secrets; never put secrets in frontend `VITE_` variables.

## 6. n8n configuration

n8n is not contacted during application startup. When configured, backend-to-n8n requests use `N8N_BASE_URL`, a request timeout, and an HMAC signature. Unavailable services are recorded as failed; synthetic execution IDs are not returned.

The four callback workflows use the n8n variables `SHOPSPHERE_API_BASE_URL` and `SHOPSPHERE_N8N_WEBHOOK_SECRET`. Set the first to the public backend origin (for example, `https://api.example.com`) and the second to the same value as backend `N8N_WEBHOOK_SECRET`. If the base URL is unset, workflows retain the local development fallback. Callback endpoints reject unauthenticated requests.

All six incoming n8n Webhook nodes use Header Auth. Create an n8n Header Auth credential with header name `X-ShopSphere-Webhook-Secret` and the same value as backend `N8N_WEBHOOK_SECRET`, then attach it to every imported workflow's Webhook node before activating it. The backend sends this header and an HMAC signature/timestamp. Restrict the credential and n8n variables to trusted administrators, and use HTTPS in production.

## 7. API, health, security and tests

Existing API prefixes and functionality are preserved, including authentication, products/categories, bag/cart, wishlists, orders/payments, admin, support/AI, automation and the local-only security lab.

`GET /api/health` runs `SELECT 1` against the configured database. It returns success only when the database responds; database failures return a generic `503` while details are logged server-side. Authenticated/private responses retain no-cache headers. JWTs are bearer tokens, so production traffic must use HTTPS.

Use Vercel Firewall or an upstream gateway to rate-limit `/api/auth/login`, `/api/auth/admin/login`, `/api/auth/register`, and public support endpoints. An in-process limiter would not reliably coordinate serverless instances.

Run backend tests:

```powershell
python -m pytest backend\tests -v
```

Tests use a unique temporary SQLite database; they do not delete or mutate either local ShopSphere database. No live MySQL connection can be claimed unless a configured MySQL database is actually available and tested.

## 8. Troubleshooting

- **Read-only `/var/database` error**: Confirm Vercel `ENVIRONMENT=production`, a persistent MySQL `DATABASE_URL`, and backend as the project root. Production rejects SQLite and never creates database directories.
- **MySQL `OperationalError`**: Check URL encoding, host/network allow-list, schema/database name, user grants, and provider health. Review server-side function logs without exposing credentials.
- **Health returns 503**: Verify the MySQL service accepts connections from the deployed function and the `DATABASE_URL` targets the migrated database.
- **n8n workflows fail**: Check `N8N_BASE_URL`, n8n availability, callback variables, and that both sides use the same webhook secret. API startup does not depend on n8n.
- **Local service startup**: Use `.\scripts\start_n8n.ps1` for the optional local n8n instance and `.\scripts\start_backend.ps1` for FastAPI.
- **Simulated payments**: UPI, Debit Card, Credit Card, and COD are demonstrations only; no real gateway charge occurs.
