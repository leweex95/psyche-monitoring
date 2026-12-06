[CmdletBinding()]
param([string]$PsychePath = (Join-Path $PSScriptRoot '..\psyche'))
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $PSScriptRoot).ProviderPath
$psyche = (Resolve-Path -LiteralPath $PsychePath).ProviderPath
$python = Join-Path $psyche '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python -PathType Leaf)) { throw 'Create the Psyche virtual environment first.' }
$npm = Get-Command npm.cmd -ErrorAction Stop
Push-Location -LiteralPath $root
try {
    if (-not (Test-Path -LiteralPath 'node_modules' -PathType Container)) {
        & $npm.Source install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    }
    & $npm.Source run build
    if ($LASTEXITCODE -ne 0) { throw 'Dashboard build failed.' }
    & $python (Join-Path $root 'bridge\local_console.py') --psyche $psyche
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
