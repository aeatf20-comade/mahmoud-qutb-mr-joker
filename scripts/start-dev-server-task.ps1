$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$port = 3000

function Test-PortListening {
  param([int]$Port)
  try {
    $listeners = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction Stop
    if ($listeners) { return $true }
  } catch {}
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $pending = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if ($pending.AsyncWaitHandle.WaitOne(500, $false)) {
      $client.EndConnect($pending)
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

$logDir = Join-Path $env:LOCALAPPDATA 'MrJoker'
if (-not (Test-Path -LiteralPath $logDir)) {
  New-Item -ItemType Directory -Path $logDir -Force | Out-Null
}
$logFile = Join-Path $logDir 'dev-server-task.log'

function Write-Log {
  param([string]$Message)
  $line = '[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
  Add-Content -LiteralPath $logFile -Value $line -Encoding UTF8
}

if (Test-PortListening -Port $port) {
  Write-Log "Port $port is already listening; skipping duplicate dev-server start."
  exit 0
}

$nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
$node = if ($nodeCommand) { $nodeCommand.Source } else { 'C:\Program Files\nodejs\node.exe' }
if (-not (Test-Path -LiteralPath $node)) {
  Write-Log "node.exe not found at $node"
  exit 1
}

$serverScript = Join-Path $projectRoot 'dev-server.mjs'
if (-not (Test-Path -LiteralPath $serverScript)) {
  Write-Log "dev-server.mjs not found at $serverScript"
  exit 1
}

$outLog = Join-Path $logDir 'dev-server-task.out.log'
$errLog = Join-Path $logDir 'dev-server-task.err.log'
Write-Log "Starting dev-server on port $port with $node"
$proc = Start-Process -FilePath $node -ArgumentList ('"' + $serverScript + '"') -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
$proc.WaitForExit()
Write-Log "dev-server exited with code $($proc.ExitCode)"
exit $proc.ExitCode
