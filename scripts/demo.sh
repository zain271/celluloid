#!/usr/bin/env bash
# Regular accounts use Compose. Only the demo database is disposable.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in check|preview) ;; *) echo 'Usage: bash scripts/demo.sh check|preview'; exit 2;; esac
[[ -f frontend/dist/index.html && -d tests/e2e/node_modules && -n "$(find backend/target -name 'celluloid-api-*.jar' -print -quit)" ]] ||
  { echo 'Run bash scripts/verify.sh first.'; exit 1; }
for port in 8080 8081 5173 4197 4173; do
  if (echo >/dev/tcp/127.0.0.1/"$port") 2>/dev/null; then
    echo "Stop the development server on port $port before running the demo."
    exit 1
  fi
done
db="celluloid-demo-$(openssl rand -hex 6)"
cleanup() {
  if [[ -n ${api:-} ]]; then kill "$api" 2>/dev/null || true; fi
  if [[ -n ${member:-} ]]; then kill "$member" 2>/dev/null || true; fi
  docker rm -fv "$db" >/dev/null 2>&1 || true
}
trap cleanup EXIT
unset SPRING_PROFILES_ACTIVE DB_JDBC_URL DB_MIGRATION_JDBC_URL SPRING_DATASOURCE_URL SPRING_FLYWAY_URL
docker compose up -d --wait --wait-timeout 90 db mailpit
export CELLULOID_PREVIEW_DEMO=1
# Scope all temporary credentials to the separate demo process.
(
export POSTGRES_PASSWORD DB_APP_PASSWORD DB_MIGRATION_PASSWORD
POSTGRES_PASSWORD=$(openssl rand -hex 24)
DB_APP_PASSWORD=$(openssl rand -hex 24)
DB_MIGRATION_PASSWORD=$(openssl rand -hex 24)
docker run -d --name "$db" -p 127.0.0.1::5432 -e POSTGRES_DB=celluloid_demo -e POSTGRES_PASSWORD \
  -e DB_APP_PASSWORD -e DB_MIGRATION_PASSWORD postgres:17-alpine >/dev/null
for attempt in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -d celluloid_demo >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$db" psql -U postgres -d celluloid_demo -v ON_ERROR_STOP=1 < infrastructure/local/roles.sql
addr=$(docker port "$db" 5432/tcp)
export DEMO_JDBC_URL="jdbc:postgresql://$addr/celluloid_demo" SPRING_PROFILES_ACTIVE=demo
export SERVER_PORT=8081 SERVER_SERVLET_SESSION_COOKIE_NAME=CELLULOID_DEMO SERVER_SERVLET_SESSION_COOKIE_PATH=/demo/api/
unset POSTGRES_PASSWORD
if [[ "$1" == check ]]; then
  export CODESPACES=false CELLULOID_CATALOGUE_TEST_PORT=4197 TMDB_READ_TOKEN=''
fi
cd backend
exec java -jar target/celluloid-api-*.jar
) &
api=$!
wait_ready() {
  for attempt in {1..120}; do
    kill -0 "$1" || exit 1
    if curl -fs --max-time 3 "http://127.0.0.1:$2/actuator/health/readiness" >/dev/null; then return; fi
    sleep 1
  done
  echo "Startup timed out on port $2."
  exit 1
}
wait_ready "$api" 8081
if [[ "$1" == check ]]; then
  (cd tests/e2e && npx playwright test --config=demo.config.ts)
  exit 0
fi
(cd backend && exec java -jar target/celluloid-api-*.jar) &
member=$!
wait_ready "$member" 8080
echo 'Open private port 5173. Ctrl+C removes the temporary demo database. Member data persists.'
(cd frontend && npm run dev)
