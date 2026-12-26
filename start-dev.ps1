$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  $runtime = Join-Path $env:LOCALAPPDATA 'DevScopeRuntime\node-v22.16.0-win-x64'
  if (Test-Path -LiteralPath (Join-Path $runtime 'node.exe')) { $env:Path = "$runtime;$env:Path" }
  else { throw 'Please install Node.js 22 or later.' }
}
if (-not (Test-Path -LiteralPath 'node_modules')) { npm.cmd ci; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } }
npm.cmd run dev
