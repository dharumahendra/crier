# Runs the devnet smoke test detached (it waits ~17 min for end_ts).
# Usage: $env:CRIER_KEYPAIR = '<path>'; powershell -File scripts/run-smoke.ps1
$ErrorActionPreference = "Stop"
if (-not $env:CRIER_KEYPAIR) { throw "Set CRIER_KEYPAIR first" }
$repo = Split-Path -Parent $PSScriptRoot
$log = Join-Path $repo "target\smoke.log"
New-Item -ItemType Directory -Force (Join-Path $repo "target") | Out-Null
$p = Start-Process -FilePath "cmd.exe" -WorkingDirectory (Join-Path $repo "scripts") `
  -ArgumentList "/c", "pnpm exec tsx smoke-devnet.ts > `"$log`" 2>&1" `
  -WindowStyle Hidden -PassThru
"started pid $($p.Id), log: $log"
