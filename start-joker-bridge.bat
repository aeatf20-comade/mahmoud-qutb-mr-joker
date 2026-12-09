@echo off
cd /d "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
powershell -NoProfile -WindowStyle Hidden -Command "$mtx = New-Object System.Threading.Mutex($false, 'Global\MrJokerBridgeWatchdog'); if (-not $mtx.WaitOne(0, $false)) { exit 0 }; try { while ($true) { if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'dev-server.mjs' -WorkingDirectory 'c:\Users\Hp\OneDrive\Desktop\mahmoud-landing' -WindowStyle Hidden }; Start-Sleep -Seconds 15 } } finally { $mtx.ReleaseMutex() }"
