#!/usr/bin/env bash
# Run the PR checks in a Codespace, preserving the local PostgreSQL volume.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  ""|--with-deps) ;;
  *) echo 'Usage: bash scripts/verify.sh [--with-deps]' >&2; exit 2 ;;
esac

echo '1/4  Checking Docker and local configuration'
docker info --format 'Docker server {{.ServerVersion}}'
docker compose version
bash scripts/setup-local.sh
git check-ignore -q .env || { echo 'Stop: .env must be ignored by Git.' >&2; exit 1; }

echo '2/4  Frontend tests, type check and production build'
(
  cd frontend
  npm ci
  npm test
  npm run build
)

echo '3/4  JUnit, Testcontainers, Flyway and API build'
(
  cd backend
  ./mvnw --batch-mode --no-transfer-progress clean verify
)

echo '4/4  Chromium smoke tests'
(
  cd tests/e2e
  npm ci
  npx playwright install "$@" --only-shell chromium
)
docker compose up -d --wait --wait-timeout 90 db mailpit
(cd tests/e2e && npm test)
echo 'PASS: all local checks completed. PostgreSQL and the test inbox are still running.'
