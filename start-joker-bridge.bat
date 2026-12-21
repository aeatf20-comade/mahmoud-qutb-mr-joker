@echo off
cd /d "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
schtasks /Run /TN "MrJokerLocalServer" >nul 2>&1
if not errorlevel 1 exit /b 0
powershell -NoProfile -WindowStyle Hidden -Command "if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'dev-server.mjs' -WorkingDirectory 'c:\Users\Hp\OneDrive\Desktop\mahmoud-landing' -WindowStyle Hidden }"
exit /b 0
