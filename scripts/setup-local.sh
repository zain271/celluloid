#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -e .env ]]; then
  echo 'Keeping the existing .env and database credentials.'
  exit 0
fi
umask 077
admin=$(openssl rand -hex 24)
migration=$(openssl rand -hex 24)
app=$(openssl rand -hex 24)
set -C
printf 'DB_PORT=5432\nDB_ADMIN_PASSWORD=%s\nDB_MIGRATION_PASSWORD=%s\nDB_APP_PASSWORD=%s\n' \
  "$admin" "$migration" "$app" > .env
echo 'Created .env for local development.'
