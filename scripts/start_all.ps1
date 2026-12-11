$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $PSScriptRoot ".shopsphere_pids.json"

Write-Host "=== ShopSphere India - Full Stack Launcher ===" -ForegroundColor Cyan

# Check dependencies
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    Write-Error "Python was not found on PATH."
    exit 1
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Error "Node.js was not found on PATH."
    exit 1
}

# Create backend environment file if needed
$BackendEnv = Join-Path $RootDir "backend\.env"
$BackendEnvExample = Join-Path $RootDir "backend\.env.example"

if (-not (Test-Path $BackendEnv) -and (Test-Path $BackendEnvExample)) {
    Copy-Item $BackendEnvExample $BackendEnv
    Write-Host "[Config] Created backend .env" -ForegroundColor Green
}

$pids = @{}

# Start n8n if installed
$N8nBin = Join-Path $RootDir "n8n_local\node_modules\.bin\n8n.cmd"

if (Test-Path $N8nBin) {
    $n8nProc = Start-Process -FilePath "powershell.exe" -ArgumentList @(
        "-NoProfile",
        "-ExecutionPolicy", "Bypass",
        "-File", (Join-Path $PSScriptRoot "start_n8n.ps1")
    ) -PassThru -WindowStyle Minimized

    $pids["n8n"] = $n8nProc.Id
    Write-Host "[n8n] Started -> http://127.0.0.1:5678" -ForegroundColor Green
}
else {
    Write-Host "[n8n] Installation not found. Skipping n8n." -ForegroundColor Yellow
}

# Start FastAPI backend
$backendProc = Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", (Join-Path $PSScriptRoot "start_backend.ps1")
) -PassThru -WindowStyle Minimized

$pids["backend"] = $backendProc.Id
Write-Host "[Backend] Started -> http://127.0.0.1:8000" -ForegroundColor Green

# Start React frontend
$frontendProc = Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoProfile",
    "-ExecutionPolicy", "Bypass",
    "-File", (Join-Path $PSScriptRoot "start_frontend.ps1")
) -PassThru -WindowStyle Minimized

$pids["frontend"] = $frontendProc.Id
Write-Host "[Frontend] Started -> http://127.0.0.1:5173" -ForegroundColor Green

# Save process IDs
$pids | ConvertTo-Json | Set-Content $PidFile -Encoding UTF8

Write-Host ""
Write-Host "ShopSphere startup commands completed." -ForegroundColor Cyan
Write-Host "Storefront : http://127.0.0.1:5173"
Write-Host "FastAPI    : http://127.0.0.1:8000/docs"
Write-Host "n8n        : http://127.0.0.1:5678"
Write-Host "Stop using : .\scripts\stop_all.ps1"
