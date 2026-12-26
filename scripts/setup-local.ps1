# Generates local credentials only. Existing settings are never replaced.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$path = Join-Path $root '.env'

if (Test-Path -LiteralPath $path) {
  Write-Host 'Keeping the existing .env and database credentials.'
  return
}

function New-CelluloidSecret {
  $bytes = New-Object byte[] 24
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $rng.GetBytes($bytes)
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
  } finally {
    $rng.Dispose()
  }
}

$settings = @(
  'DB_PORT=5432'
  "DB_ADMIN_PASSWORD=$(New-CelluloidSecret)"
  "DB_MIGRATION_PASSWORD=$(New-CelluloidSecret)"
  "DB_APP_PASSWORD=$(New-CelluloidSecret)"
)
$settings | Out-File -FilePath $path -Encoding ascii -NoClobber
Write-Host 'Created .env for local development.'
