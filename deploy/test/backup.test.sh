#!/usr/bin/env bash
# Tests the parts of backup-lib.sh that need no server, with a stub `curl` for Sentry.
# Run: bash deploy/test/backup.test.sh
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
failures=0
check() {
  if [ "$2" = "$3" ]; then echo "  ok: $1"; else echo "  FAIL: $1 (wanted '$3', got '$2')"; failures=$((failures + 1)); fi
}

SANDBOX="$(mktemp -d)"
trap 'rm -rf "$SANDBOX"' EXIT
mkdir -p "$SANDBOX/bin"
export SANDBOX
# curl records its arguments and any body piped to it, as Sentry would receive them.
cat >"$SANDBOX/bin/curl" <<'STUB'
#!/usr/bin/env bash
{ echo "curl $*"; for a in "$@"; do [ "$a" = "@-" ] && cat; done; } >>"$SANDBOX/curl.log"
STUB
chmod +x "$SANDBOX/bin/curl"
export PATH="$SANDBOX/bin:$PATH"

# shellcheck source=../backup-lib.sh
. "$HERE/../backup-lib.sh"
export LOG_NAME=test

echo "settings are read, never sourced"
printf "FIRST=1\nFIRST=2\nQUOTED='a b'\nEVIL=\$(touch %s/pwned)\n" "$SANDBOX" >"$SANDBOX/x.env"
check "the last value wins" "$(env_value "$SANDBOX/x.env" FIRST)" 2
check "quotes are dropped" "$(env_value "$SANDBOX/x.env" QUOTED)" "a b"
env_value "$SANDBOX/x.env" EVIL >/dev/null
check "nothing in the file runs" "$([ -e "$SANDBOX/pwned" ] && echo yes || echo no)" no

echo "backup.env is checked before a backup starts"
good_env() {
  cat >"$SANDBOX/backup.env" <<EOF
BACKUP_S3_ENDPOINT=https://abc.eu.r2.cloudflarestorage.com
BACKUP_S3_BUCKET=omniva-backups
BACKUP_S3_ACCESS_KEY_ID=key
BACKUP_S3_SECRET_ACCESS_KEY=secret
BACKUP_AGE_OWNER_RECIPIENT=age1owner
BACKUP_AGE_DRILL_RECIPIENT=age1drill
EOF
}
export BACKUP_ENV_FILE="$SANDBOX/backup.env"
good_env
check "a complete file loads" "$( (load_backup_settings && echo loaded) 2>&1 | tail -1)" loaded
sed -i 's/age1owner/age1replace-with-your-public-key/' "$SANDBOX/backup.env"
check "a placeholder is refused" "$( (load_backup_settings 2>&1 | grep -c 'BACKUP_AGE_OWNER_RECIPIENT is not set'))" 1
good_env
sed -i 's/age1owner/AGE-SECRET-KEY-1ABC/' "$SANDBOX/backup.env"
check "a private key is refused" "$( (load_backup_settings 2>&1 | grep -c 'PRIVATE age key'))" 1
good_env
sed -i 's/age1owner/age1drill/' "$SANDBOX/backup.env"
check "the same key for both recipients is refused" "$( (load_backup_settings 2>&1 | grep -c 'same key'))" 1

echo "Sentry reports"
check "a UUID has the right shape" "$(new_uuid | grep -cE '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$')" 1
printf 'SENTRY_DSN=https://0123abcd@o9.ingest.de.sentry.io/4242\n' >"$SANDBOX/prod.env"
sentry_setup "$SANDBOX/prod.env"
check "the DSN is split" "$SENTRY_KEY $SENTRY_HOST $SENTRY_PROJECT" "0123abcd o9.ingest.de.sentry.io 4242"
sentry_checkin in_progress 11111111-1111-4111-a111-111111111111 >/dev/null
check "the check-in goes to the backup monitor" "$(grep -c 'api/4242/cron/backup/0123abcd/' "$SANDBOX/curl.log")" 1
check "the check-in schedules the monitor" "$(grep -c '"schedule":{"type":"crontab","value":"30 2 \* \* \*"}' "$SANDBOX/curl.log")" 1
sentry_alert backup.size-anomaly '{"artifact":"database.dump","bytes":10}' >/dev/null
check "an alert is an OperationalAlert event" "$(grep -c '"tags":{"context":"OperationalAlert","alert":"backup.size-anomaly"}' "$SANDBOX/curl.log")" 1
check "an alert names a step or a size, escaped" "$(grep -c 'backup.size-anomaly {\\"artifact\\":\\"database.dump\\",\\"bytes\\":10}' "$SANDBOX/curl.log")" 1
printf 'SENTRY_DSN=not-a-dsn\n' >"$SANDBOX/prod.env"
: >"$SANDBOX/curl.log"
sentry_setup "$SANDBOX/prod.env" >/dev/null
sentry_alert backup.failed '{}' >/dev/null
check "a missing or malformed DSN sends nothing" "$(wc -c <"$SANDBOX/curl.log" | tr -d ' ')" 0

if [ "$failures" -eq 0 ]; then echo "all passed"; else echo "$failures failed"; exit 1; fi
