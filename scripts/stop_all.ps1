$ErrorActionPreference = "SilentlyContinue"
$PidFile = Join-Path $PSScriptRoot ".shopsphere_pids.json"

if (-not (Test-Path $PidFile)) {
    Write-Host "[ShopSphere] No .shopsphere_pids.json found. Nothing to stop." -ForegroundColor Yellow
    exit 0
}

$pids = Get-Content -Raw $PidFile | ConvertFrom-Json

function Stop-ProcessTree([int]$ParentPid) {
    $children = Get-CimInstance Win32_Process | Where-Object { $_.ParentProcessId -eq $ParentPid }
    foreach ($child in $children) {
        Stop-ProcessTree -ParentPid $child.ProcessId
    }
    Stop-Process -Id $ParentPid -Force -ErrorAction SilentlyContinue
}

foreach ($prop in $pids.PSObject.Properties) {
    $procId = [int]$prop.Value
    Write-Host "[ShopSphere] Stopping $($prop.Name) (PID $procId)..." -ForegroundColor Cyan
    Stop-ProcessTree -ParentPid $procId
}

Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
Write-Host "[ShopSphere] All project services stopped cleanly." -ForegroundColor Green
