#!/usr/bin/env bash
# Shared by backup.sh and restore-drill.sh (spec, Operations; ADR 0013, ADR 0023). Sourced, never run.
#
# It holds what both need: reading settings without ever sourcing a secrets file, the S3 client
# (rclone, run as a container) for the Cloudflare R2 bucket, and the reports to Sentry. Nothing
# it sends names a person or holds a row's content: a step, a count or a size at most.

# shellcheck disable=SC2034 # a library: the scripts that source it use these
# What the bucket holds, under BACKUP_PREFIX (one folder per environment, one per backup):
#   production/2026-12-16T023000Z/database.dump.age   pg_dump -Fc of the whole database
#   production/2026-12-16T023000Z/roles.sql.age       the roles, without passwords
#   production/2026-12-16T023000Z/files.tar.age       the files volume (files are already
#                                                     encrypted per workspace; this is a second layer)
#   production/2026-12-16T023000Z/manifest.json.age   what the backup should hold, uploaded LAST,
#                                                     so a folder with a manifest is a whole backup
BACKUP_PREFIX=production
MANIFEST_NAME=manifest.json
# The backup window (ADR 0013, update of 15 Dec 2026): older backups are deleted, so a shredded
# Workspace key is gone from every backup within this many days. The bucket's own lifecycle rule
# (runbook, "Cloudflare R2") says the same, as a second line.
RETENTION_DAYS=14
# rclone, pinned. Its container runs as the caller, so files it downloads belong to them.
RCLONE_IMAGE=rclone/rclone:1.68.2
# Sentry's Developer plan has ONE cron monitor, and the nightly backup holds it.
SENTRY_BACKUP_MONITOR=backup

log() { printf '%s %s: %s\n' "$(date -u +%H:%M:%S)" "${LOG_NAME:-backup}" "$*"; }
die() {
  log "ERROR: $*"
  exit 1
}

# env_value FILE KEY: the last value KEY has in a KEY=value file, without quotes or a carriage
# return. The file is read, never sourced: it holds secrets, and `source` would run anything in it.
env_value() {
  sed -n "s/^$2=//p" "$1" 2>/dev/null | tail -n 1 | tr -d "\"'\r"
}

# require_setting NAME VALUE: dies when a setting is empty or still a placeholder from an example.
require_setting() {
  case "$2" in
    '' | *replace-with* | *example.com*) die "$1 is not set in $BACKUP_ENV_FILE" ;;
  esac
}

# load_backup_settings: reads $BACKUP_ENV_FILE into the BACKUP_* variables the scripts use.
load_backup_settings() {
  [ -f "$BACKUP_ENV_FILE" ] || die "$BACKUP_ENV_FILE does not exist: create it from backup.env.example"
  S3_ENDPOINT=$(env_value "$BACKUP_ENV_FILE" BACKUP_S3_ENDPOINT)
  S3_BUCKET=$(env_value "$BACKUP_ENV_FILE" BACKUP_S3_BUCKET)
  S3_ACCESS_KEY_ID=$(env_value "$BACKUP_ENV_FILE" BACKUP_S3_ACCESS_KEY_ID)
  S3_SECRET_ACCESS_KEY=$(env_value "$BACKUP_ENV_FILE" BACKUP_S3_SECRET_ACCESS_KEY)
  S3_PROVIDER=$(env_value "$BACKUP_ENV_FILE" BACKUP_S3_PROVIDER)
  S3_PROVIDER=${S3_PROVIDER:-Cloudflare}
  AGE_OWNER_RECIPIENT=$(env_value "$BACKUP_ENV_FILE" BACKUP_AGE_OWNER_RECIPIENT)
  AGE_DRILL_RECIPIENT=$(env_value "$BACKUP_ENV_FILE" BACKUP_AGE_DRILL_RECIPIENT)
  require_setting BACKUP_S3_ENDPOINT "$S3_ENDPOINT"
  require_setting BACKUP_S3_BUCKET "$S3_BUCKET"
  require_setting BACKUP_S3_ACCESS_KEY_ID "$S3_ACCESS_KEY_ID"
  require_setting BACKUP_S3_SECRET_ACCESS_KEY "$S3_SECRET_ACCESS_KEY"
  require_setting BACKUP_AGE_OWNER_RECIPIENT "$AGE_OWNER_RECIPIENT"
  require_setting BACKUP_AGE_DRILL_RECIPIENT "$AGE_DRILL_RECIPIENT"
  case "$AGE_OWNER_RECIPIENT$AGE_DRILL_RECIPIENT" in
    *AGE-SECRET-KEY*) die "$BACKUP_ENV_FILE holds a PRIVATE age key: it takes the public ones (age1...) only" ;;
  esac
  [ "$AGE_OWNER_RECIPIENT" != "$AGE_DRILL_RECIPIENT" ] ||
    die "the owner's and the drill's recipients are the same key: the owner's private key must stay offline"
}

# age_encrypt: stdin to stdout, encrypted to the owner's key and the drill's key.
age_encrypt() {
  age -r "$AGE_OWNER_RECIPIENT" -r "$AGE_DRILL_RECIPIENT"
}

# write_rclone_env FILE: the R2 settings for the rclone container, in a file made readable by
# the caller alone. Passed with --env-file, so no secret is ever on a command line.
write_rclone_env() {
  (
    umask 077
    cat >"$1" <<EOF
RCLONE_CONFIG_R2_TYPE=s3
RCLONE_CONFIG_R2_PROVIDER=$S3_PROVIDER
RCLONE_CONFIG_R2_ENDPOINT=$S3_ENDPOINT
RCLONE_CONFIG_R2_ACCESS_KEY_ID=$S3_ACCESS_KEY_ID
RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=$S3_SECRET_ACCESS_KEY
RCLONE_CONFIG_R2_ENV_AUTH=false
RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
RCLONE_CONFIG=/dev/null
HOME=/tmp
EOF
  )
}

# run_rclone ARGS...: runs rclone against the bucket as the remote "r2:". $RCLONE_ENV_FILE is the
# file write_rclone_env made, and $WORK_DIR is mounted at /work for uploads and downloads.
run_rclone() {
  docker run --rm --env-file "$RCLONE_ENV_FILE" --user "$(id -u):$(id -g)" \
    -v "$WORK_DIR:/work" "$RCLONE_IMAGE" "$@"
}

# remote PATH: where PATH is in the bucket, as rclone names it.
remote() {
  printf 'r2:%s/%s' "$S3_BUCKET" "$1"
}

# new_uuid: a random version 4 UUID, from /dev/urandom so it needs no tool but od.
new_uuid() {
  local h
  h=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
  printf '%s-%s-4%s-a%s-%s\n' "${h:0:8}" "${h:8:4}" "${h:13:3}" "${h:17:3}" "${h:20:12}"
}

# ── Sentry ───────────────────────────────────────────────────────────────────────────────────
# From the host, with curl: a cron check-in for the nightly backup (it catches a run that never
# happens), and an error event for anything else. The DSN is the API's SENTRY_DSN, read from the
# production env file. Sentry being unreachable never fails a backup.

# sentry_setup ENV_FILE: reads the DSN. Leaves SENTRY_KEY empty when there is none.
sentry_setup() {
  SENTRY_KEY=''
  SENTRY_HOST=''
  SENTRY_PROJECT=''
  SENTRY_ENVIRONMENT_NAME=production
  local dsn
  dsn=$(env_value "$1" SENTRY_DSN)
  # https://<key>@<host>/<project>
  if [[ "$dsn" =~ ^https://([0-9a-f]+)@([^/]+)/([0-9]+)$ ]]; then
    SENTRY_KEY=${BASH_REMATCH[1]}
    SENTRY_HOST=${BASH_REMATCH[2]}
    SENTRY_PROJECT=${BASH_REMATCH[3]}
    SENTRY_DSN_URL=$dsn
  else
    log "warning: no usable SENTRY_DSN in $1: nothing will be reported to Sentry"
  fi
}

# sentry_checkin STATUS CHECK_IN_ID: in_progress, ok or error, for the monitor "backup". The
# first call creates the monitor: 02:30 UTC every day, a 2 hour margin before it counts as
# missed, and a runtime over 90 minutes counts as failed.
sentry_checkin() {
  [ -n "$SENTRY_KEY" ] || return 0
  curl --silent --show-error --max-time 20 --output /dev/null \
    -X POST "https://$SENTRY_HOST/api/$SENTRY_PROJECT/cron/$SENTRY_BACKUP_MONITOR/$SENTRY_KEY/" \
    -H 'Content-Type: application/json' \
    --data-raw "{\"status\":\"$1\",\"check_in_id\":\"$2\",\"environment\":\"$SENTRY_ENVIRONMENT_NAME\",\"monitor_config\":{\"schedule\":{\"type\":\"crontab\",\"value\":\"30 2 * * *\"},\"timezone\":\"UTC\",\"checkin_margin\":120,\"max_runtime\":90}}" ||
    log "warning: the Sentry check-in ($1) was not delivered"
}

# sentry_alert NAME DETAILS_JSON: an error event shaped like the API's OperationalAlerts, which
# Sentry's alert rule for the `OperationalAlert` context already emails. DETAILS_JSON holds
# step names, counts and sizes only, never content.
sentry_alert() {
  log "ALERT $1 $2"
  [ -n "$SENTRY_KEY" ] || return 0
  local id sent
  id=$(new_uuid | tr -d '-')
  sent=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  printf '{"event_id":"%s","sent_at":"%s","dsn":"%s"}\n{"type":"event"}\n{"event_id":"%s","timestamp":"%s","platform":"other","level":"error","logger":"%s","environment":"%s","message":"%s %s","tags":{"context":"OperationalAlert","alert":"%s"}}\n' \
    "$id" "$sent" "$SENTRY_DSN_URL" "$id" "$sent" "${LOG_NAME:-backup}" "$SENTRY_ENVIRONMENT_NAME" \
    "$1" "$(printf '%s' "$2" | sed 's/"/\\"/g')" "$1" |
    curl --silent --show-error --max-time 20 --output /dev/null \
      -X POST "https://$SENTRY_HOST/api/$SENTRY_PROJECT/envelope/" \
      -H 'Content-Type: application/x-sentry-envelope' --data-binary @- ||
    log "warning: the Sentry event $1 was not delivered"
}
