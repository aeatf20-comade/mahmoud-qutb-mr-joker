@echo off
cd /d "c:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'dev-server.mjs' -WorkingDirectory 'c:\Users\Hp\OneDrive\Desktop\mahmoud-landing' -WindowStyle Hidden }"
