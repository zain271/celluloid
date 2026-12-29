#!/usr/bin/env bash
# Use the just-built image, a private disposable PG volume and the catalogue fixture.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B infrastructure/aws/pilot/test_deploy.py
work=$(mktemp -d)
db="celluloid-pilot-test-$(openssl rand -hex 6)"
image=celluloid:local-check
cleanup() {
  if [[ -n ${api:-} ]]; then kill "$api" || true; fi
  if [[ -n ${fixture:-} ]]; then kill "$fixture" || true; fi
  if [[ -n ${copy:-} ]]; then docker rm -v "$copy" >/dev/null || true; fi
  docker rm -fv "$db" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
copy=$(docker create "$image")
docker cp "$copy:/app/app.jar" "$work/app.jar"
unzip -qo "$work/app.jar" 'BOOT-INF/lib/*' 'BOOT-INF/classes/db/*' -d "$work"
export POSTGRES_PASSWORD DB_APP_PASSWORD DB_MIGRATION_PASSWORD PILOT_ONE PILOT_TWO PILOT_GATE
POSTGRES_PASSWORD=$(openssl rand -hex 24)
DB_APP_PASSWORD=$(openssl rand -hex 24)
DB_MIGRATION_PASSWORD=$(openssl rand -hex 24)
PILOT_ONE=$(openssl rand -hex 24)
PILOT_TWO=$(openssl rand -hex 24)
PILOT_GATE=$(openssl rand -hex 24)
docker run -d --name "$db" -p 127.0.0.1::5432 -e POSTGRES_DB=celluloid -e POSTGRES_PASSWORD \
  -e DB_APP_PASSWORD -e DB_MIGRATION_PASSWORD postgres:17-alpine >/dev/null
for i in {1..60}; do
  if docker exec "$db" pg_isready -h 127.0.0.1 -U postgres -d celluloid >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$db" psql -U postgres -d celluloid -v ON_ERROR_STOP=1 <infrastructure/local/roles.sql
addr=$(docker port "$db" 5432/tcp)
export DB_JDBC_URL="jdbc:postgresql://$addr/celluloid"
java -cp "$work/BOOT-INF/lib/*:$work/BOOT-INF/classes" infrastructure/aws/pilot/Prepare.java
export PILOT_AUTH_SHA256
PILOT_AUTH_SHA256=$(cd infrastructure/aws/pilot && python3 -Bc 'import smoke; print(smoke.digest())')
node tests/e2e/catalogue-fixture.mjs >"$work/fixture.log" 2>&1 &
fixture=$!
export SPRING_PROFILES_ACTIVE=prod,pilot SPRING_FLYWAY_ENABLED=false DB_MIGRATION_PASSWORD=disabled
export SMTP_HOST=mail.invalid SMTP_USERNAME=disabled SMTP_PASSWORD=disabled MAIL_FROM=pilot@example.invalid
export SERVER_ADDRESS=127.0.0.1 PORT=8080 CELLULOID_CATALOGUE_TEST_PORT=4197 TMDB_READ_TOKEN=''
(cd "$work"; exec java -jar app.jar) >"$work/boot.log" 2>&1 &
api=$!
for i in {1..90}; do
  kill -0 "$fixture" "$api" || { echo 'Pilot startup failed. Check ports 4197 and 8080.'; exit 1; }
  if curl -fs --max-time 3 http://127.0.0.1:8080/actuator/health/liveness >/dev/null; then
    python3 -B infrastructure/aws/pilot/smoke.py
    if [[ ${GITHUB_ACTIONS:-} == true && ${OPERATION:-} == deploy ]]; then
      mv "$work/BOOT-INF" "$PILOT_CLASSES/"
    fi
    exit 0
  fi
  sleep 1
done
echo 'Pilot startup timed out.'
exit 1
