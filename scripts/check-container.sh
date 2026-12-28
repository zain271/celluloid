#!/usr/bin/env bash
# Disposable smoke test. No Compose volumes, developer secrets or AWS credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
image=celluloid:local-check
docker build -t "$image" .
[[ $(docker image inspect -f '{{.Config.User}}' "$image") == 10001:10001 ]]
id="celluloid-check-$(openssl rand -hex 6)"
cleanup() {
  docker rm -fv "$id-api" "$id-db" >/dev/null 2>&1 || true
  docker network rm "$id" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create "$id" >/dev/null
export POSTGRES_PASSWORD=$(openssl rand -hex 24)
export DB_APP_PASSWORD=$(openssl rand -hex 24)
export DB_MIGRATION_PASSWORD=$(openssl rand -hex 24)
docker run -d --name "$id-db" --network "$id" --network-alias db \
  -e POSTGRES_DB=celluloid -e POSTGRES_PASSWORD -e DB_APP_PASSWORD -e DB_MIGRATION_PASSWORD \
  postgres:17-alpine >/dev/null
for attempt in {1..60}; do
  if docker exec "$id-db" pg_isready -h 127.0.0.1 -U postgres -d celluloid >/dev/null; then break; fi
  sleep 1
done
docker exec -i "$id-db" psql -U postgres -d celluloid -v ON_ERROR_STOP=1 < infrastructure/local/roles.sql
docker run -d --name "$id-api" --network "$id" --memory=1g --cpus=0.25 \
  -p 127.0.0.1::8080 -e DB_JDBC_URL=jdbc:postgresql://db:5432/celluloid \
  -e DB_APP_PASSWORD -e DB_MIGRATION_PASSWORD -e SMTP_HOST=mail.invalid \
  -e SMTP_USERNAME=smoke -e SMTP_PASSWORD=smoke -e MAIL_FROM=test@example.invalid \
  "$image" >/dev/null
port=$(docker port "$id-api" 8080/tcp)
port=${port##*:}
for attempt in {1..150}; do
  if curl -fs --max-time 3 "http://127.0.0.1:$port/actuator/health/readiness" >/dev/null; then
    bash scripts/check-bundle.sh "$port"
    echo 'PASS: Celluloid container verified. Removing temporary containers and database.'
    exit 0
  fi
  [[ $(docker inspect -f '{{.State.Running}}' "$id-api") == true ]] || break
  sleep 1
done
docker logs --tail 60 "$id-api" >&2
exit 1
