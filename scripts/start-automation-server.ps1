param(
  [switch]$InstallStartup,
  [switch]$RemoveStartup,
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectRoot

$StartupDir = [Environment]::GetFolderPath("Startup")
$StartupCmd = Join-Path $StartupDir "MrJoker-24x7-Automation.cmd"

if ($RemoveStartup) {
  if (Test-Path $StartupCmd) {
    Remove-Item -Force $StartupCmd
    Write-Host "Removed Mr. Joker 24/7 Startup launcher: $StartupCmd" -ForegroundColor Yellow
  } else {
    Write-Host "No Startup launcher found." -ForegroundColor Gray
  }
  exit 0
}

if ($InstallStartup) {
  $ScriptPath = Join-Path $ProjectRoot "scripts\start-automation-server.ps1"
  $Content = "@echo off`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Minimized -File `"$ScriptPath`" -Port $Port`r`n"
  Set-Content -Path $StartupCmd -Value $Content -Encoding ASCII
  Write-Host "✅ Installed Mr. Joker 24/7 Auto-Start on Windows Login: $StartupCmd" -ForegroundColor Green
  exit 0
}

$env:PORT = "$Port"
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host " 🤖 Mr. Joker 24/7 Autonomous Automation Server Watchdog" -ForegroundColor Cyan
Write-Host " Workspace : $ProjectRoot" -ForegroundColor Gray
Write-Host " Dashboard : http://localhost:$Port/command-center" -ForegroundColor Green
Write-Host " Webhooks  : http://localhost:$Port/api/joker-automation?action=webhook&hook=lead-quote" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Cyan

while ($true) {
  $started = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
  Write-Host "[$started] Starting Mr. Joker Server + 24/7 Automation Scheduler..." -ForegroundColor Cyan
  node dev-server.mjs
  $code = $LASTEXITCODE
  if ($code -eq 0) {
    Write-Host "[Watchdog] Server exited cleanly (port already active or intentional stop)." -ForegroundColor Yellow
    break
  }
  Write-Host "[Watchdog] Server exited with code $code — auto-restarting in 3 seconds..." -ForegroundColor Red
  Start-Sleep -Seconds 3
}
