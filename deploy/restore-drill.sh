#!/usr/bin/env bash
# The monthly restore drill (spec, Operations; ADR 0013, ADR 0023). Runs on the server, as the
# `omniva` user. GitHub Actions only STARTS it, once a month, over SSH (restore-drill.yml) and
# reports whether it passed: no backup, no key and no user data ever reaches GitHub.
#
#   /srv/omniva/restore-drill.sh
#
# What it does:
#   1. finds the newest backup in the R2 bucket (the newest folder that has a manifest),
#      downloads it, decrypts the manifest with the drill key, and checks the sha256 and size
#      of every downloaded file against it;
#   2. starts a throwaway PostgreSQL: a container of its own on a network of its own, no
#      published port, its data in memory (tmpfs). Decrypted data is only ever piped, never
#      written to disk, except the manifest, which holds names and counts;
#   3. restores the roles, then the dump, with pg_restore --exit-on-error;
#   4. checks the files archive decrypts and holds the number of entries the manifest says;
#   5. runs the API image's run-restore-drill against the restored database: migrations equal
#      the manifest's, row-level security on every workspace-owned table, and every table's
#      row count equal to the manifest's (apps/api/src/platform/restore-drill);
#   6. removes the container, network and downloads, whatever happened;
#   7. on a pass, notes the time (the nightly backup alerts if no pass is recent);
#      on a failure, alerts in Sentry and exits non-zero, which fails the workflow.
#
# It never connects to production's database.
#
# Settings, all optional (the defaults are the server's; tests change them):
#   OMNIVA_ROOT          Where the deploy files live. Default: /srv/omniva.
#   DRILL_KEY            The drill's private age key. Default: /srv/omniva/backup/drill.key.
#   DRILL_CHECK_IMAGE    The image that runs the checks. Default: the API image of the release
#                        production runs now.
#   DRILL_TMPFS_SIZE     Memory the throwaway database may use. Default: 2g.
set -euo pipefail
shopt -s inherit_errexit

ROOT="${OMNIVA_ROOT:-/srv/omniva}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_NAME=restore-drill
# shellcheck source=backup-lib.sh
. "$SCRIPT_DIR/backup-lib.sh"

ENVIRONMENT=production
PRODUCTION_ENV_FILE="${BACKUP_PRODUCTION_ENV_FILE:-$ROOT/$ENVIRONMENT/.env}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backup}"
BACKUP_ENV_FILE="${BACKUP_ENV_FILE:-$BACKUP_DIR/backup.env}"
STATE_DIR="$BACKUP_DIR/state"
DRILL_KEY="${DRILL_KEY:-$BACKUP_DIR/drill.key}"
# The same major version and image as compose.production.yml's postgres service.
POSTGRES_IMAGE=postgres:17-alpine
TMPFS_SIZE="${DRILL_TMPFS_SIZE:-2g}"
DATABASE_USER=omniva
DATABASE_NAME=omniva
DATABASE_WAIT_SECONDS=90

STEP=start
SCRATCH=''
DRILL_ID=''
# Set when the checks ran and raised their own alert, so this script does not raise a second.
CHECKS_ALERTED=false

cleanup() {
  local status=$?
  trap - EXIT
  if [ -n "$DRILL_ID" ]; then
    docker rm -f -v "$DRILL_ID-db" "$DRILL_ID-check" >/dev/null 2>&1 || true
    docker network rm "$DRILL_ID" >/dev/null 2>&1 || true
  fi
  [ -z "$SCRATCH" ] || rm -rf "$SCRATCH"
  if [ "$status" -ne 0 ]; then
    if [ "$CHECKS_ALERTED" = false ]; then
      sentry_alert restore-drill.failed "{\"failed\":\"$STEP\"}"
    fi
    log "FAILED at step: $STEP"
  fi
  exit "$status"
}

# in_database PROGRAM ARGS...: runs a PostgreSQL client program inside the throwaway container.
in_database() {
  docker exec -i "$DRILL_ID-db" "$@"
}

# decrypted NAME: the decrypted artifact on stdout, never on disk.
decrypted() {
  age -d -i "$DRILL_KEY" <"$WORK_DIR/$1.age"
}

find_newest_backup() {
  local listing
  listing=$(run_rclone lsf -R --files-only --include "$MANIFEST_NAME.age" "$(remote "$BACKUP_PREFIX")")
  NEWEST=$(printf '%s\n' "$listing" | sort | tail -n 1 | cut -d/ -f1)
  [[ "$NEWEST" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{6}Z$ ]] || die "the bucket holds no complete backup"
  log "the newest backup is $NEWEST"
}

# check_downloads: every artifact the manifest names was downloaded whole, byte for byte.
check_downloads() {
  local name bytes sha found=0 actual_bytes actual_sha
  while read -r name bytes sha; do
    [ -f "$WORK_DIR/$name.age" ] || die "$name.age was not downloaded"
    actual_bytes=$(wc -c <"$WORK_DIR/$name.age" | tr -d ' ')
    actual_sha=$(sha256sum "$WORK_DIR/$name.age" | cut -d' ' -f1)
    [ "$actual_bytes" = "$bytes" ] || die "$name.age is $actual_bytes bytes, the manifest says $bytes"
    [ "$actual_sha" = "$sha" ] || die "$name.age does not match the manifest's sha256"
    log "$name: size and sha256 match the manifest"
    found=$((found + 1))
  done < <(sed -n 's/.*"name": "\([^"]*\)", "encryptedBytes": \([0-9]*\), "sha256": "\([0-9a-f]*\)".*/\1 \2 \3/p' "$WORK_DIR/$MANIFEST_NAME")
  [ "$found" -eq 3 ] || die "the manifest names $found files, not the 3 a backup has"
}

start_database() {
  local password
  password=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
  DRILL_ID="omniva-drill-$(date +%s)-$$"
  # A bridge of its own: the database is only on it, with the checks, and publishes no port.
  docker network create "$DRILL_ID" >/dev/null
  docker run -d --name "$DRILL_ID-db" --network "$DRILL_ID" \
    --tmpfs "/var/lib/postgresql/data:rw,size=$TMPFS_SIZE" --memory 2g \
    -e POSTGRES_USER="$DATABASE_USER" -e POSTGRES_DB="$DATABASE_NAME" -e POSTGRES_PASSWORD="$password" \
    "$POSTGRES_IMAGE" >/dev/null
  # Over TCP, which the container only answers after its set-up has finished.
  local waited=0
  until in_database pg_isready -h 127.0.0.1 -U "$DATABASE_USER" -d "$DATABASE_NAME" -q; do
    [ "$waited" -lt "$DATABASE_WAIT_SECONDS" ] || die "the throwaway database did not start"
    sleep 1
    waited=$((waited + 1))
  done
  RESTORED_DATABASE_URL="postgresql://$DATABASE_USER:$password@$DRILL_ID-db:5432/$DATABASE_NAME"
}

main() {
  for command in docker age tar sha256sum curl; do
    command -v "$command" >/dev/null || die "$command is not installed"
  done
  [ -f "$DRILL_KEY" ] || die "$DRILL_KEY does not exist: server-setup.sh makes it"
  install -d -m 0700 "$BACKUP_DIR" "$STATE_DIR"
  sentry_setup "$PRODUCTION_ENV_FILE"
  trap cleanup EXIT

  STEP=settings
  load_backup_settings
  local release
  release=$(tr -d '[:space:]' <"$ROOT/$ENVIRONMENT/current-tag" 2>/dev/null || true)
  [ -n "$release" ] || [ -n "${DRILL_CHECK_IMAGE:-}" ] || die "$ROOT/$ENVIRONMENT/current-tag is empty: no release has been deployed"
  CHECK_IMAGE="${DRILL_CHECK_IMAGE:-${OMNIVA_IMAGE_REGISTRY:-ghcr.io/mohaned178}/omniva-api:$release}"
  SCRATCH=$(mktemp -d "$BACKUP_DIR/drill.XXXXXX")
  WORK_DIR="$SCRATCH/backup"
  mkdir -m 700 "$WORK_DIR"
  RCLONE_ENV_FILE="$SCRATCH/rclone.env"
  write_rclone_env "$RCLONE_ENV_FILE"

  STEP='find'
  find_newest_backup
  STEP=download
  run_rclone copy "$(remote "$BACKUP_PREFIX/$NEWEST")" /work
  STEP=manifest
  decrypted "$MANIFEST_NAME" >"$WORK_DIR/$MANIFEST_NAME"
  # Names, counts and checksums only: readable by the check container, which runs as another user.
  chmod 0644 "$WORK_DIR/$MANIFEST_NAME"
  STEP=checksums
  check_downloads

  STEP=database
  start_database
  STEP=roles
  # Roles that already exist (omniva itself) are refused, harmlessly; the restore below fails
  # if one it needs is missing.
  decrypted roles.sql | in_database psql -U "$DATABASE_USER" -d postgres -X -q >/dev/null
  STEP=restore
  decrypted database.dump | in_database pg_restore -U "$DATABASE_USER" -d "$DATABASE_NAME" --exit-on-error
  log "the database restored without an error"

  STEP=files
  local entries expected
  entries=$(decrypted files.tar | tar -tf - | wc -l | tr -d ' ')
  expected=$(sed -n 's/.*"files": {"entries": \([0-9]*\)}.*/\1/p' "$WORK_DIR/$MANIFEST_NAME")
  [ -n "$expected" ] || die "the manifest has no file count"
  [ "$entries" = "$expected" ] || die "the files archive holds $entries entries, the manifest says $expected"
  log "files.tar decrypts and holds $entries entries, as the manifest says"

  STEP=checks
  docker image inspect "$CHECK_IMAGE" >/dev/null 2>&1 || docker pull -q "$CHECK_IMAGE" >/dev/null
  (
    umask 077
    {
      echo "RESTORED_DATABASE_URL=$RESTORED_DATABASE_URL"
      echo "BACKUP_MANIFEST_FILE=/backup/$MANIFEST_NAME"
      [ -z "$SENTRY_KEY" ] || echo "SENTRY_DSN=$SENTRY_DSN_URL"
    } >"$SCRATCH/check.env"
  )
  local code=0
  # No docker compose and no production settings: the check sees the restored database, the
  # manifest and Sentry, and nothing else. It is on the throwaway network, which can reach out.
  docker run --rm --name "$DRILL_ID-check" --network "$DRILL_ID" --env-file "$SCRATCH/check.env" \
    -v "$WORK_DIR/$MANIFEST_NAME:/backup/$MANIFEST_NAME:ro" "$CHECK_IMAGE" \
    node dist/platform/restore-drill/run-restore-drill.js || code=$?
  if [ "$code" -eq 1 ]; then
    CHECKS_ALERTED=true # it raised restore-drill.failed itself
    die "the checks on the restored backup failed"
  elif [ "$code" -ne 0 ]; then
    die "the checks could not run (exit $code)"
  fi

  STEP='done'
  date +%s >"$STATE_DIR/last-drill-ok"
  log "PASSED: $NEWEST restored and matches its manifest"
}

main "$@"
