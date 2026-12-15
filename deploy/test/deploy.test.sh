#!/usr/bin/env bash
# Tests deploy.sh with a stub `docker` and `curl`, so it needs no server. Run: bash deploy/test/deploy.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$HERE/../deploy.sh"
OLD=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
NEW=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
failures=0

# The stubs: `docker compose ... up` records the tag it started; `curl` answers as an API at
# that tag. BAD_TAG makes that tag's worker report down; MIGRATE_FAILS fails the migrations.
make_sandbox() {
  SANDBOX="$(mktemp -d)"
  mkdir -p "$SANDBOX/bin" "$SANDBOX/root/staging"
  printf 'OMNIVA_ENVIRONMENT=staging\nWEB_ORIGIN=https://staging.example.test\n' >"$SANDBOX/root/staging/.env"
  cat >"$SANDBOX/bin/docker" <<'STUB'
#!/usr/bin/env bash
echo "docker $*" >>"$SANDBOX/calls.log"
case " $* " in
  *" run "*) [ -z "${MIGRATE_FAILS:-}" ] || exit 1 ;;
  *" up "*) echo "$OMNIVA_IMAGE_TAG" >"$SANDBOX/running" ;;
esac
exit 0
STUB
  cat >"$SANDBOX/bin/curl" <<'STUB'
#!/usr/bin/env bash
[ -f "$SANDBOX/running" ] || exit 22
tag="$(cat "$SANDBOX/running")"
worker=up
[ "$tag" != "${BAD_TAG:-}" ] || worker=down
echo "{\"status\":\"ok\",\"checkedAt\":\"2026-01-01T00:00:00.000Z\",\"release\":\"$tag\",\"components\":{\"api\":\"up\",\"database\":\"up\",\"redis\":\"up\",\"worker\":\"$worker\"}}"
STUB
  chmod +x "$SANDBOX/bin/docker" "$SANDBOX/bin/curl"
}

run_deploy() {
  PATH="$SANDBOX/bin:$PATH" OMNIVA_ROOT="$SANDBOX/root" \
    HEALTH_TIMEOUT=2 HEALTH_INTERVAL=1 bash "$SCRIPT" staging "$1" >"$SANDBOX/out.log" 2>&1
}

check() {
  if [ "$2" = "$3" ]; then echo "  ok: $1"; else echo "  FAIL: $1 (wanted '$3', got '$2')"; failures=$((failures + 1)); fi
}

echo "a first deploy has no previous tag and succeeds"
make_sandbox
export SANDBOX
BAD_TAG="" run_deploy "$NEW"; check "exit code" "$?" 0
check "current tag" "$(cat "$SANDBOX/root/staging/current-tag")" "$NEW"
check "no previous tag file" "$([ -f "$SANDBOX/root/staging/previous-tag" ] && echo yes || echo no)" no
check "migrations ran before the restart" \
  "$(grep -n -e ' run ' -e ' up ' "$SANDBOX/calls.log" | head -1 | grep -c ' run ')" 1

echo "a second deploy remembers the previous tag"
BAD_TAG="" run_deploy "$OLD"; BAD_TAG="" run_deploy "$NEW"; check "exit code" "$?" 0
check "previous tag" "$(cat "$SANDBOX/root/staging/previous-tag")" "$OLD"
check "running" "$(cat "$SANDBOX/running")" "$NEW"

echo "an unhealthy deploy rolls back and fails"
make_sandbox
BAD_TAG="" run_deploy "$OLD"
BAD_TAG="$NEW" run_deploy "$NEW"; rc=$?; check "exit code is non-zero" "$((rc != 0))" 1
check "running tag is the old one" "$(cat "$SANDBOX/running")" "$OLD"
check "current tag is still the old one" "$(cat "$SANDBOX/root/staging/current-tag")" "$OLD"

echo "an unhealthy first deploy fails without a rollback"
make_sandbox
BAD_TAG="$NEW" run_deploy "$NEW"; rc=$?; check "exit code is non-zero" "$((rc != 0))" 1
check "says there is nothing to roll back to" "$(grep -c 'no earlier release' "$SANDBOX/out.log")" 1

echo "failed migrations stop the deploy before any restart"
make_sandbox
BAD_TAG="" run_deploy "$OLD"
MIGRATE_FAILS=1 BAD_TAG="" run_deploy "$NEW"; rc=$?; check "exit code is non-zero" "$((rc != 0))" 1
check "still running the old tag" "$(cat "$SANDBOX/running")" "$OLD"

echo "an env file for another environment is refused"
make_sandbox
printf 'OMNIVA_ENVIRONMENT=production\nWEB_ORIGIN=https://example.test\n' >"$SANDBOX/root/staging/.env"
BAD_TAG="" run_deploy "$NEW"; rc=$?; check "exit code is non-zero" "$((rc != 0))" 1
check "nothing was started" "$([ -f "$SANDBOX/running" ] && echo yes || echo no)" no

echo "bad arguments are refused"
make_sandbox
BAD_TAG="" run_deploy "not-a-sha"; rc=$?; check "exit code is non-zero" "$((rc != 0))" 1

if [ "$failures" -eq 0 ]; then echo "all passed"; else echo "$failures failed"; exit 1; fi
