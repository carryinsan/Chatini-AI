$ErrorActionPreference = 'Stop'
$Root = Get-Location
$ApiDir = Join-Path $Root 'api'
$CatchAll = '[...path].js'
if (-not (Test-Path -LiteralPath (Join-Path $ApiDir $CatchAll))) {
    throw "Run this script from the project root after extracting the NEXUS patch. Missing api/$CatchAll"
}
Get-ChildItem -LiteralPath $ApiDir -File -Filter '*.js' -Force |
    Where-Object { $_.Name -ne $CatchAll } |
    Remove-Item -Force
Write-Host 'NEXUS API migration applied: api/[...path].js is the only root-level API function.'
