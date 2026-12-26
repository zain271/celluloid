#!/usr/bin/env bash
# Local development only. Restarts the Compose database.
set -euo pipefail
cd "$(dirname "$0")/.."

ready() {
  for attempt in {1..20}; do
    if curl -fs --max-time 5 http://127.0.0.1:8080/actuator/health/readiness |
      grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'; then
      return 0
    fi
    sleep 2
  done
  echo 'Readiness failed. Check the Spring Boot terminal.' >&2
  return 1
}

sql() {
  docker compose exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d celluloid -c "$1"
}

ready
if [[ $(sql "SELECT count(*) FROM flyway_schema_history WHERE version = '1' AND success") != 1 ]]; then
  echo 'Expected one successful V1 migration.' >&2
  exit 1
fi
marker="CEL-17-$(openssl rand -hex 16)"
provider=$((8000000000000 + RANDOM * 32768 + RANDOM))
filter="tmdb_id = $provider AND title = '$marker'"
cleanup() {
  sql "DELETE FROM films WHERE $filter"
}
sql "INSERT INTO films (tmdb_id,title) VALUES ($provider,'$marker')"
trap cleanup EXIT
echo 'Readiness and V1 passed. Restarting the local database...'
docker compose restart db
ready
if [[ $(sql "SELECT count(*) FROM films WHERE $filter") != 1 ]]; then
  echo 'Missing fixture after restart.' >&2
  exit 1
fi
cleanup
trap - EXIT
echo 'PASS: readiness recovered, the film survived restart, and the fixture was removed.'
