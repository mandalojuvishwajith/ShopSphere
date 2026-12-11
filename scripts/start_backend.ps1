$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$BackendDir = Join-Path $RootDir "backend"

Write-Host "[ShopSphere] Starting FastAPI Backend on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Set-Location $BackendDir
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
