$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "[ShopSphere] Starting React Frontend on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
Set-Location $RootDir
npm.cmd run dev -- --host 127.0.0.1 --port 5173
