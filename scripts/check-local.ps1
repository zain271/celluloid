# Local smoke check. Restarts the Compose database and removes its own fixture.
$ErrorActionPreference = 'Stop'
$probe = 'http://127.0.0.1:8080/actuator/health/readiness'

function Wait-CelluloidApi {
  for ($i = 0; $i -lt 15; $i++) {
    try {
      if ((Invoke-RestMethod -Uri $probe -TimeoutSec 5).status -eq 'UP') { return }
    } catch {
      # The connection pool may still be replacing stale connections.
    }
    Start-Sleep -Seconds 2
  }
  throw 'Readiness did not return UP. Check the Spring Boot terminal.'
}

function Invoke-CelluloidSql([string]$Sql) {
  $result = docker compose exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d celluloid -c $Sql
  if ($LASTEXITCODE -ne 0) { throw 'Local database check failed.' }
  return $result
}

Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  Wait-CelluloidApi
  $v1 = Invoke-CelluloidSql "SELECT count(*) FROM flyway_schema_history WHERE version = '1' AND success"
  if ($v1 -ne '1') { throw 'Expected one successful V1 migration.' }
  $marker = 'CEL-17-' + [Guid]::NewGuid().ToString('N')
  $providerId = [long]8000000000000 + (Get-Random -Minimum 1 -Maximum 2147483647)
  $filter = "tmdb_id = $providerId AND title = '$marker'"
  Invoke-CelluloidSql "INSERT INTO films (tmdb_id, title) VALUES ($providerId, '$marker')"
  try {
    Write-Host 'Readiness and V1 passed. Restarting the local PostgreSQL container...'
    docker compose restart db
    if ($LASTEXITCODE -ne 0) { throw 'Database restart failed.' }
    Wait-CelluloidApi
    $rows = Invoke-CelluloidSql "SELECT count(*) FROM films WHERE $filter"
    if ($rows -ne '1') { throw 'Could not find the fixture after restart.' }
  } finally {
    Invoke-CelluloidSql "DELETE FROM films WHERE $filter"
  }
  Write-Host 'PASS: readiness recovered, the film survived restart, and the fixture was removed.'
} finally {
  Pop-Location
}
