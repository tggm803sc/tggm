$ErrorActionPreference = "Stop"

Write-Host "=== TGG RDC REMOTE START ===" -ForegroundColor Cyan

$npx = (Get-Command npx.cmd -ErrorAction SilentlyContinue)
if (-not $npx) {
    Write-Host "[FAIL] npx.cmd not found. Run TGG_RDC_Preflight.ps1 first." -ForegroundColor Red
    exit 2
}

Write-Host "[START] Launching Remote Desktop Commander remote agent..." -ForegroundColor Yellow
Write-Host "[NOTE] Keep this PowerShell window open while the device is connected." -ForegroundColor Yellow

& npx.cmd @wonderwhy-er/desktop-commander@latest remote
$code = $LASTEXITCODE

Write-Host "[EXIT] Remote agent returned code $code"
exit $code
