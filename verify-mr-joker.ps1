# verify-mr-joker.ps1 — ملخص تحقق نهائي لمشروع mahmoud-landing
$ErrorActionPreference = "Continue"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

Write-Output "=== verify-mr-joker ==="
Write-Output ("Root: " + $root)

# 1) Server health
try {
  $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:3000/api/joker-engineer?action=ping" -TimeoutSec 5
  Write-Output ("SERVER: UP (HTTP " + $r.StatusCode + ")")
} catch {
  Write-Output ("SERVER: DOWN (" + $_.Exception.Message + ")")
}

# 2) Root npm test
Write-Output "--- npm test (root) ---"
$out = & npm test 2>&1
$code = $LASTEXITCODE
$out | Select-Object -Last 6 | ForEach-Object { Write-Output $_ }
Write-Output ("ROOT_TESTS_EXIT: " + $code)

# 3) notes-pro npm test
Write-Output "--- npm test (projects/notes-pro) ---"
Push-Location (Join-Path $root "projects/notes-pro")
$out2 = & npm test 2>&1
$code2 = $LASTEXITCODE
Pop-Location
$out2 | Select-Object -Last 6 | ForEach-Object { Write-Output $_ }
Write-Output ("NOTES_PRO_TESTS_EXIT: " + $code2)

Write-Output "=== summary ==="
if ($code -eq 0 -and $code2 -eq 0) { Write-Output "VERIFY: ALL_PASS" } else { Write-Output "VERIFY: FAILURES" }
