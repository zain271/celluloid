#!/usr/bin/env bash
# Read-only HTTP probes for a disposable local production-profile server.
set -euo pipefail
port=${1:?Pass the loopback port}
[[ "$port" =~ ^[0-9]+$ ]]
url="http://127.0.0.1:$port"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
get() { curl --max-time 5 -fsS "$url$1"; }
for path in /actuator/health/readiness /actuator/health/liveness; do
  get "$path" | grep -Eq '"status"[[:space:]]*:[[:space:]]*"UP"'
done
get / > "$tmp/index"
grep -q 'id="root"' "$tmp/index"
for path in /films /films/438631 /diary /my-films /watchlist /analytics /credits /profile /profile/viewer /edit-profile /members /people/123; do
  get "$path" | cmp - "$tmp/index"
done
for type in js css; do
  asset=$(grep -oE "/assets/[-_a-zA-Z0-9]+\.$type" "$tmp/index" | head -1)
  get "$asset" > "$tmp/$type"
  [[ -s "$tmp/$type" ]]
  ! cmp -s "$tmp/index" "$tmp/$type" || exit 1
done
curl --max-time 5 -fsS -D "$tmp/headers" "$url/api/v1/session/csrf" -o /dev/null
for flag in Secure HttpOnly SameSite=Lax; do
  grep -i '^set-cookie: JSESSIONID=' "$tmp/headers" | grep -qi "$flag"
done
for path in /api/v1/viewings /api/v1/library /api/v1/library/analytics /api/v1/profiles/viewer /status /api/unknown /actuator/env /.env; do
  status=$(curl --max-time 5 -sS -o /dev/null -w '%{http_code}' "$url$path")
  [[ "$status" == 401 || "$status" == 403 || "$status" == 404 ]] || {
    echo "FAIL: $path returned $status" >&2
    exit 1
  }
done
echo 'PASS: health, UI deep links, assets, secure session cookie and private routes.'
