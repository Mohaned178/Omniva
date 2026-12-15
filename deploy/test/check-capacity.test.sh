#!/usr/bin/env bash
# Tests check-capacity.sh with stub `df`, `docker` and `curl`, so it needs no server.
# Run: bash deploy/test/check-capacity.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SCRIPT="$HERE/../check-capacity.sh"
DSN='https://publickey@o1.ingest.de.sentry.io/4242'
failures=0

# The stubs: `df` reports the share DF_ROOT for / and DF_DOCKER for Docker's data root; `docker
# run` (rclone) reports BUCKET_BYTES for the bucket's size; `curl` keeps what it was asked to send.
make_sandbox() {
  SANDBOX="$(mktemp -d)"
  mkdir -p "$SANDBOX/bin" "$SANDBOX/root/production" "$SANDBOX/root/backup"
  printf 'OMNIVA_ENVIRONMENT=production\nSENTRY_DSN=%s\nFILE_STORAGE_ENDPOINT=https://acct.r2.cloudflarestorage.com\nFILE_STORAGE_BUCKET=files\nFILE_STORAGE_ACCESS_KEY_ID=AKIA\nFILE_STORAGE_SECRET_ACCESS_KEY=topsecret\n' "$DSN" >"$SANDBOX/root/production/.env"
  cat >"$SANDBOX/bin/df" <<'STUB'
#!/usr/bin/env bash
share=${DF_ROOT:-10}
[ "$2" = / ] || share=${DF_DOCKER:-10}
printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 100 %s 50 %s%% %s\n' "$share" "$share" "$2"
STUB
  cat >"$SANDBOX/bin/docker" <<'STUB'
#!/usr/bin/env bash
case "$1" in
  info) echo /var/lib/docker ;;
  run) echo "docker $* key=$RCLONE_S3_SECRET_ACCESS_KEY" >>"$SANDBOX/docker.log"
       echo "{\"count\":3,\"bytes\":${BUCKET_BYTES:-1000},\"sizeless\":0}" ;;
esac
STUB
  cat >"$SANDBOX/bin/curl" <<'STUB'
#!/usr/bin/env bash
echo "curl $*" >>"$SANDBOX/curl.log"
cat >>"$SANDBOX/envelope.log"
exit "${CURL_EXIT:-0}"
STUB
  chmod +x "$SANDBOX/bin/df" "$SANDBOX/bin/docker" "$SANDBOX/bin/curl"
}

run_check() {
  PATH="$SANDBOX/bin:$PATH" OMNIVA_ROOT="$SANDBOX/root" bash "$SCRIPT" >"$SANDBOX/out.log" 2>"$SANDBOX/err.log"
}

check() {
  if [ "$2" = "$3" ]; then echo "  ok: $1"; else echo "  FAIL: $1 (wanted '$3', got '$2')"; failures=$((failures + 1)); fi
}

count() { grep -c -- "$1" "$2" 2>/dev/null || true; }

export SANDBOX

echo "nothing is over 80%: nothing is sent"
make_sandbox
DF_ROOT=79 DF_DOCKER=10 BUCKET_BYTES=7999999999 run_check; check "exit code" "$?" 0
check "alerts" "$(count ALERT "$SANDBOX/out.log")" 0
check "nothing sent" "$([ -f "$SANDBOX/curl.log" ] && echo yes || echo no)" no

echo "disk use at 80% on / alerts"
make_sandbox
DF_ROOT=80 DF_DOCKER=10 run_check; check "exit code" "$?" 0
check "one alert" "$(count ALERT "$SANDBOX/out.log")" 1
check "names the mount and share" "$(count 'capacity.disk-near {"mount":"/","usedPercent":80' "$SANDBOX/out.log")" 1
check "sent to the DSN's envelope address" "$(count 'https://o1.ingest.de.sentry.io/api/4242/envelope/' "$SANDBOX/curl.log")" 1
check "with the DSN's key" "$(count 'sentry_key=publickey' "$SANDBOX/curl.log")" 1
check "as an OperationalAlert error" "$(count '"type":"OperationalAlert"' "$SANDBOX/envelope.log")" 1
check "tagged for the alert rule" "$(count '"context":"OperationalAlert"' "$SANDBOX/envelope.log")" 1

echo "Docker's data root over 80% alerts on its own"
make_sandbox
DF_ROOT=10 DF_DOCKER=91 run_check
check "names docker" "$(count 'capacity.disk-near {"mount":"docker","usedPercent":91' "$SANDBOX/out.log")" 1

echo "R2 at 80% of the free 10 GB alerts, and never shows its keys"
make_sandbox
BUCKET_BYTES=8000000000 run_check
check "one alert" "$(count 'capacity.r2-near' "$SANDBOX/out.log")" 1
check "numbers only" "$(count '"usedBytes":8000000000' "$SANDBOX/out.log")" 1
check "the key reached rclone by environment" "$(count 'key=topsecret' "$SANDBOX/docker.log")" 1
check "the key is not on a command line" "$(count 'topsecret' "$SANDBOX/curl.log")$(grep -c -- '-e RCLONE_S3_SECRET_ACCESS_KEY ' "$SANDBOX/docker.log")" 01
check "the key is not in the output" "$(cat "$SANDBOX/out.log" "$SANDBOX/err.log" "$SANDBOX/envelope.log" | grep -c topsecret)" 0

echo "buckets are added up across files"
make_sandbox
printf 'BACKUP_S3_ENDPOINT=https://acct.r2.cloudflarestorage.com\nBACKUP_S3_BUCKET=backups\nBACKUP_S3_ACCESS_KEY_ID=B\nBACKUP_S3_SECRET_ACCESS_KEY=C\n' >"$SANDBOX/root/backup/backup.env"
BUCKET_BYTES=4500000000 run_check
check "9 GB is over 80%" "$(count '"usedBytes":9000000000' "$SANDBOX/out.log")" 1

echo "a failing send is reported, and the check still ends well"
make_sandbox
DF_ROOT=95 CURL_EXIT=22 run_check; check "exit code" "$?" 0
check "says it did not reach Sentry" "$(count 'did not reach Sentry' "$SANDBOX/err.log")" 1

echo "DRY_RUN prints and sends nothing"
make_sandbox
DF_ROOT=95 DRY_RUN=true run_check
check "alert printed" "$(count ALERT "$SANDBOX/out.log")" 1
check "nothing sent" "$([ -f "$SANDBOX/curl.log" ] && echo yes || echo no)" no

if [ "$failures" -eq 0 ]; then echo "all passed"; else echo "$failures failed"; exit 1; fi
