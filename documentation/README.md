# ShopSphere India — Complete E-Commerce Platform, n8n Automation & AutoShield Security Lab

## 1. Overview
ShopSphere India is a full-stack Indian e-commerce platform built with:
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, GSAP, Lenis, Three.js, React Three Fiber & Drei (`Frozen Sky × Electric Teal` Liquid Glass UI, Indian `₹` INR formatting, Indian `+91` / PIN validation, simulated Indian payments).
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2.0, SQLite (`database/shopsphere.db`), PyJWT, bcrypt, Pydantic v2.
- **Automation**: Self-hosted local `n8n` with 6 exported JSON workflows (`n8n_workflows/`).
- **Security Lab**: Isolated **AutoShield Security Testing Lab** (`/security-lab`) demonstrating Webhook Spoofing, Replay Attack, and AI Prompt Injection before/after remediations.

---

## 2. Required Software
- **Node.js** `v26.x` (use `npm.cmd` and `npx.cmd` on Windows if PowerShell script execution policy blocks `.ps1` shims)
- **Python** `3.12.x` (`python -m pip` and `python -m uvicorn`)
- **Docker**: Not required (local `n8n` is installed directly into `n8n_local/` via `npm.cmd`)

---

## 3. Installation Instructions

### Frontend dependencies
```powershell
npm.cmd install
```

### Backend dependencies
```powershell
python -m pip install -r backend\requirements.txt
```

### Self-hosted n8n (without Docker)
```powershell
New-Item -ItemType Directory -Force -Path n8n_local | Out-Null
npm.cmd install --prefix n8n_local n8n --no-audit --no-fund
```

---

## 4. Environment Variables
Copy `backend\.env.example` to `backend\.env` (automatically handled by `scripts\start_all.ps1`):
- `DATABASE_URL`: Defaults to `sqlite:///D:/reviewtechhackathonauto/database/shopsphere.db`
- `JWT_SECRET_KEY`: Secret for signing HS256 JWT access tokens
- `N8N_BASE_URL`: `http://127.0.0.1:5678`
- `N8N_WEBHOOK_SECRET`: Shared HMAC-SHA256 secret between FastAPI and n8n
- `GEMINI_API_KEY`: Optional backend-only Gemini key for Workflow 5 AI support (falls back to deterministic mode if unset)
- `ENABLE_SECURITY_LAB`: `true` in local development/test; automatically disabled when `ENVIRONMENT=production`

---

## 5. Database Setup & Seed Accounts
SQLite tables and seed data are created automatically on FastAPI startup (`backend/app/services/seed.py`):
- **6 Categories**: Spatial, Audio, Computing, Wearables, Home, Accessories
- **8 INR Hardware Products**: Stored numerically in INR (`₹12,999` to `₹1,64,999`)
- **Demo Customer**: `aarav.sharma@shopsphere.in` / `SphereCust#2026`
- **Demo Admin**: `admin@shopsphere.in` / `SphereAdmin#2026`

---

## 6. n8n Workflows (`n8n_workflows/`)
1. `01_order_processing.json` (`ss-wf-01-order-processing`)
2. `02_payment_processing.json` (`ss-wf-02-payment-processing`)
3. `03_inventory_management.json` (`ss-wf-03-inventory-management`)
4. `04_customer_notifications.json` (`ss-wf-04-customer-notifications`)
5. `05_ai_customer_support.json` (`ss-wf-05-ai-customer-support`)
6. `06_order_monitoring.json` (`ss-wf-06-order-monitoring`)

`scripts\start_n8n.ps1` imports all 6 workflows into `n8n_local\.n8n_data` and activates them automatically.

---

## 7. Starting & Stopping Services

### Start all services
```powershell
.\scripts\start_all.ps1
```
Service URLs:
- **Storefront**: `http://127.0.0.1:5173`
- **FastAPI Docs**: `http://127.0.0.1:8000/docs`
- **n8n UI & Webhooks**: `http://127.0.0.1:5678`

### Start individual services
```powershell
.\scripts\start_n8n.ps1
.\scripts\start_backend.ps1
.\scripts\start_frontend.ps1
```

### Stop all project services
```powershell
.\scripts\stop_all.ps1
```

---

## 8. Running Tests

### Backend & Security Lab pytest suite
```powershell
python -m pytest backend\tests -v
```

### Frontend TypeScript & Production Build
```powershell
npm.cmd run build
```

---

## 9. Troubleshooting
- **PowerShell `npm.ps1` execution policy error**: Always use `npm.cmd` and `npx.cmd`.
- **`n8n` offline in Admin Console**: Run `.\scripts\start_n8n.ps1`. The backend intentionally marks n8n workflow executions as `failed` with the genuine connection error when n8n is unreachable rather than fabricating execution IDs.
- **Simulated Payments**: UPI, Debit Card, Credit Card, and COD are simulated demonstrations only. To test a simulated payment failure, enter a UPI ID ending in `@fail` or toggle **Test Payment Failure** during checkout.
