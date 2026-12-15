# ============================================================================
# Mr. Joker PowerShell Environment & A-to-Z Toolkit
# Shared between Windows PowerShell 5.1 and PowerShell 7+ (pwsh)
# ============================================================================

# 1. Full UTF-8 Encoding (fixes Arabic & Unicode I/O)
try {
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [Console]::InputEncoding  = $utf8NoBom
    [Console]::OutputEncoding = $utf8NoBom
    $OutputEncoding           = $utf8NoBom
    if ($Host.Name -eq 'ConsoleHost') {
        chcp 65001 > $null 2>&1
    }
} catch {}

# 2. Modern PSReadLine Experience (Predictive IntelliSense + History Search)
if (Get-Module -ListAvailable -Name PSReadLine) {
    try {
        Import-Module PSReadLine -ErrorAction SilentlyContinue
        Set-PSReadLineOption -BellStyle None -ErrorAction SilentlyContinue
        Set-PSReadLineOption -HistoryNoDuplicates -ErrorAction SilentlyContinue
        Set-PSReadLineOption -MaximumHistoryCount 10000 -ErrorAction SilentlyContinue
        Set-PSReadLineKeyHandler -Key UpArrow -Function HistorySearchBackward -ErrorAction SilentlyContinue
        Set-PSReadLineKeyHandler -Key DownArrow -Function HistorySearchForward -ErrorAction SilentlyContinue
        Set-PSReadLineKeyHandler -Key Tab -Function MenuComplete -ErrorAction SilentlyContinue
        # Predictive IntelliSense (PSReadLine 2.2+)
        $psrlVer = (Get-Module PSReadLine).Version
        if ($psrlVer -and $psrlVer -ge [version]'2.2.0') {
            Set-PSReadLineOption -PredictionSource History -ErrorAction SilentlyContinue
            Set-PSReadLineOption -PredictionViewStyle InlineView -ErrorAction SilentlyContinue
        }
    } catch {}
}

# 3. Mr. Joker Environment Variables
$env:JOKER_ROOT = "C:\Users\Hp\OneDrive\Desktop\mahmoud-landing"
$env:JOKER_URL  = "http://127.0.0.1:3000"

# Helper: Read admin secret from .env.local without printing it
function Get-JokerSecret {
    $envFile = Join-Path $env:JOKER_ROOT ".env.local"
    if (-not (Test-Path $envFile)) { return $null }
    $line = Get-Content $envFile -ErrorAction SilentlyContinue | Where-Object {
        $_ -match '^\s*(JOKER_ADMIN_SECRET|JOKER_SECRET|ADMIN_TOKEN)\s*='
    } | Select-Object -First 1
    if (-not $line) { return $null }
    $val = ($line -split '=', 2)[1].Trim().Trim('"').Trim("'")
    return $val
}

# Helper: Call Mr. Joker Executor API
function Invoke-JokerApi {
    param(
        [Parameter(Mandatory)][string]$Endpoint,
        [string]$Method = "POST",
        [hashtable]$Body
    )
    $headers = @{ "Content-Type" = "application/json; charset=utf-8" }
    $secret = Get-JokerSecret
    if ($secret) {
        $headers["x-joker-secret"] = $secret
        $headers["x-joker-token"]  = $secret
    }
    $uri = "$($env:JOKER_URL)$Endpoint"
    $params = @{
        Uri         = $uri
        Method      = $Method
        Headers     = $headers
        ErrorAction = "Stop"
    }
    if ($Body) {
        $json = $Body | ConvertTo-Json -Depth 10
        $params["Body"] = [System.Text.Encoding]::UTF8.GetBytes($json)
    }
    return Invoke-RestMethod @params
}

# 4. Navigation & Workspace Freedom
function joker-cd {
    param([string]$Slug)
    if (-not $Slug) {
        Set-Location $env:JOKER_ROOT
        return
    }
    $candidates = @(
        (Join-Path $env:JOKER_ROOT "projects\$Slug"),
        (Join-Path $env:JOKER_ROOT "generated-projects\$Slug"),
        (Join-Path $env:JOKER_ROOT $Slug)
    )
    foreach ($c in $candidates) {
        if (Test-Path $c -PathType Container) {
            Set-Location $c
            return
        }
    }
    Write-Warning "Project folder not found for '$Slug'. Use 'joker-projects' to list available projects."
}
Set-Alias -Name jcd -Value joker-cd -Scope Global -ErrorAction SilentlyContinue

# 5. Server Lifecycle Management
function joker-start {
    $listening = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if ($listening) {
        Write-Host "[Mr. Joker] Server is already running on port 3000 (PID: $($listening[0].OwningProcess))." -ForegroundColor Green
        return
    }
    Start-Process -FilePath "node" -ArgumentList "dev-server.mjs" -WorkingDirectory $env:JOKER_ROOT -WindowStyle Hidden
    Start-Sleep -Seconds 2
    $check = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if ($check) {
        Write-Host "[Mr. Joker] Server started on http://localhost:3000 (PID: $($check[0].OwningProcess))." -ForegroundColor Cyan
    } else {
        Write-Warning "[Mr. Joker] Server did not bind to port 3000 yet. Check dev-server.mjs logs."
    }
}

function joker-stop {
    $conns = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    if (-not $conns) {
        Write-Host "[Mr. Joker] No server listening on port 3000." -ForegroundColor Yellow
        return
    }
    foreach ($pidVal in ($conns.OwningProcess | Select-Object -Unique)) {
        Stop-Process -Id $pidVal -Force -ErrorAction SilentlyContinue
        Write-Host "[Mr. Joker] Stopped process PID $pidVal." -ForegroundColor Yellow
    }
}

function joker-restart {
    joker-stop
    Start-Sleep -Milliseconds 700
    joker-start
}

# 6. Status, Projects & A-to-Z Execution Commands
function joker-status {
    $conn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
    Write-Host "=== Mr. Joker Status ===" -ForegroundColor Cyan
    Write-Host "Root       : $env:JOKER_ROOT"
    Write-Host "PowerShell : $($PSVersionTable.PSVersion) ($($PSVersionTable.PSEdition))"
    if ($conn) {
        Write-Host "Server     : RUNNING on port 3000 (PID $($conn[0].OwningProcess))" -ForegroundColor Green
        try {
            $ping = Invoke-RestMethod -Uri "$($env:JOKER_URL)/api/joker-engineer?action=ping" -TimeoutSec 3
            Write-Host "API Ping   : OK" -ForegroundColor Green
        } catch {
            Write-Host "API Ping   : $($_.Exception.Message)" -ForegroundColor Yellow
        }
    } else {
        Write-Host "Server     : STOPPED (run 'joker-start')" -ForegroundColor Red
    }
    $ctxPath = Join-Path $env:JOKER_ROOT "project-context.json"
    if (Test-Path $ctxPath) {
        try {
            $ctx = Get-Content $ctxPath -Raw -Encoding UTF8 | ConvertFrom-Json
            Write-Host "Active Proj: $($ctx.activeSlug) -> $($ctx.activeDir)"
        } catch {}
    }
}
Set-Alias -Name jst -Value joker-status -Scope Global -ErrorAction SilentlyContinue

function joker-projects {
    $projDir = Join-Path $env:JOKER_ROOT "projects"
    if (Test-Path $projDir) {
        Get-ChildItem $projDir -Directory | Select-Object Name, LastWriteTime | Format-Table -AutoSize
    }
}
Set-Alias -Name jls -Value joker-projects -Scope Global -ErrorAction SilentlyContinue

function joker-run {
    param(
        [Parameter(Mandatory, Position = 0)][string]$Prompt,
        [string]$Slug
    )
    $body = @{ action = "run_custom_task"; prompt = $Prompt }
    if ($Slug) { $body["slug"] = $Slug }
    Write-Host "[Mr. Joker] Executing A-to-Z task..." -ForegroundColor Cyan
    $res = Invoke-JokerApi -Endpoint "/api/joker-executor" -Method "POST" -Body $body
    $res | ConvertTo-Json -Depth 6
}
Set-Alias -Name jrun -Value joker-run -Scope Global -ErrorAction SilentlyContinue

function joker-test {
    param([string]$Slug)
    if ($Slug) {
        $res = Invoke-JokerApi -Endpoint "/api/joker-executor" -Method "POST" -Body @{ action = "test_project"; slug = $Slug }
        $res.steps | ForEach-Object { Write-Host $_ }
    } else {
        Push-Location $env:JOKER_ROOT
        try {
            node scripts/smoke-test.mjs
        } finally {
            Pop-Location
        }
    }
}
Set-Alias -Name jtest -Value joker-test -Scope Global -ErrorAction SilentlyContinue

function joker-scaffold {
    param([Parameter(Mandatory)][string]$Slug)
    $res = Invoke-JokerApi -Endpoint "/api/joker-executor" -Method "POST" -Body @{ action = "scaffold_fullstack"; slug = $Slug }
    $res.steps | ForEach-Object { Write-Host $_ }
}

function joker-export {
    param([string]$Slug)
    $body = @{ action = "export_desktop" }
    if ($Slug) { $body["slug"] = $Slug }
    $res = Invoke-JokerApi -Endpoint "/api/joker-executor" -Method "POST" -Body $body
    $res.steps | ForEach-Object { Write-Host $_ }
}

function joker-open {
    joker-start
    $secret = Get-JokerSecret
    $url = if ($secret) { "http://localhost:3000/command-center?token=$secret" } else { "http://localhost:3000/command-center" }
    Start-Process $url
}

function joker-help {
    Write-Host @"
=== Mr. Joker PowerShell Commands ===
  joker-cd [slug]      (jcd)   Jump to Mr. Joker root or projects/<slug>
  joker-status         (jst)   Check server, API ping, and active project
  joker-projects       (jls)   List all projects in projects/
  joker-start                  Start dev-server.mjs on port 3000
  joker-stop                   Stop server on port 3000
  joker-restart                Restart dev-server.mjs
  joker-run "<task>"   (jrun)  Execute an A-to-Z task via Mr. Joker Executor
  joker-test [slug]    (jtest) Run smoke tests (global or specific project)
  joker-scaffold <slug>        Scaffold Full-Stack layers for a project
  joker-export [slug]          Export clean zip to Desktop
  joker-open                   Start server & open Command Center in browser
"@ -ForegroundColor Cyan
}
