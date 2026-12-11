$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
$N8nLocal = Join-Path $RootDir "n8n_local"
$N8nBin = Join-Path $N8nLocal "node_modules\.bin\n8n.cmd"
$N8nUserFolder = Join-Path $RootDir "n8n_local\.n8n_data"
$WorkflowDir = Join-Path $RootDir "n8n_workflows"

if (-not (Test-Path $N8nBin)) {
    Write-Host "[ShopSphere] n8n is not installed in n8n_local. Run: npm.cmd install --prefix n8n_local n8n" -ForegroundColor Yellow
    exit 1
}

New-Item -ItemType Directory -Force -Path $N8nUserFolder | Out-Null
$env:N8N_USER_FOLDER = $N8nUserFolder
$env:N8N_HOST = "127.0.0.1"
$env:N8N_PORT = "5678"
$env:N8N_PROTOCOL = "http"
$env:WEBHOOK_URL = "http://127.0.0.1:5678/"
$env:N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS = "false"
$env:N8N_DIAGNOSTICS_ENABLED = "false"
$env:N8N_PERSONALIZATION_ENABLED = "false"
$env:N8N_USE_WORKFLOW_PUBLICATION_SERVICE = "false"

Write-Host "[ShopSphere] Importing and activating 6 ShopSphere workflows..." -ForegroundColor Cyan
Get-ChildItem $WorkflowDir -Filter "*.json" | ForEach-Object {
    & $N8nBin import:workflow --input=$($_.FullName) | Out-Null
    $wfJson = Get-Content -Raw $_.FullName | ConvertFrom-Json
    if ($wfJson.id) {
        & $N8nBin publish:workflow --id=$($wfJson.id) | Out-Null
    }
}

Write-Host "[ShopSphere] Starting self-hosted n8n on http://127.0.0.1:5678 ..." -ForegroundColor Cyan
& $N8nBin start
