#!/usr/bin/env bash
# The nightly backup of production (spec, Operations; ADR 0013, ADR 0023). Run by the systemd
# timer omniva-backup.timer as the `omniva` user (server-setup.sh installs both), or by hand:
#
#   /srv/omniva/backup.sh
#
# What it does, in order:
#   1. takes ONE consistent snapshot of the database, and counts every table and lists the
#      applied migrations inside it, so the manifest matches the dump exactly;
#   2. dumps the database (pg_dump -Fc, from that snapshot) and the roles, and archives the
#      files volume, each encrypted with `age` to TWO recipients as it streams: the owner's
#      key (private half kept offline, for a real restore) and the drill's key (private half on
#      this server, for the monthly restore drill). No plaintext is ever written to disk;
#   3. writes the manifest, encrypted the same way;
#   4. uploads to the Cloudflare R2 bucket, the manifest LAST, so a folder holding a manifest
#      is a whole backup;
#   5. deletes backups older than RETENTION_DAYS (backup-lib.sh);
#   6. reports to Sentry: a cron check-in on every run (a run that never happens is missed),
#      an error event when a step fails, and one when a size is far from the last backup's.
#
# The manifest is the contract with apps/api/src/platform/restore-drill/backup-manifest.ts.
# One line for each artifact, migration and table, so restore-drill.sh reads it with sed:
#   { "version": 1, "createdAt", "release", "artifacts": [{name, encryptedBytes, sha256}],
#     "migrations": [...], "rows": {table: count}, "files": {"entries": n} }
#
# Settings, all optional (the defaults are the server's; tests change them):
#   OMNIVA_ROOT               Where the deploy files live. Default: /srv/omniva.
#   BACKUP_POSTGRES_CONTAINER The production database's container. Default: omniva-production-postgres-1.
#   BACKUP_FILES_VOLUME       The production files volume. Default: omniva-production_files.
#   BACKUP_TAR_IMAGE          An image with GNU tar, to archive the volume. Default: the API image.
set -euo pipefail
shopt -s inherit_errexit
# The last stage of a pipeline runs in this shell, so stage_artifact can note what it staged.
shopt -s lastpipe

ROOT="${OMNIVA_ROOT:-/srv/omniva}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_NAME=backup
# shellcheck source=backup-lib.sh
. "$SCRIPT_DIR/backup-lib.sh"

ENVIRONMENT=production
PRODUCTION_ENV_FILE="${BACKUP_PRODUCTION_ENV_FILE:-$ROOT/$ENVIRONMENT/.env}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backup}"
BACKUP_ENV_FILE="${BACKUP_ENV_FILE:-$BACKUP_DIR/backup.env}"
STATE_DIR="$BACKUP_DIR/state"
POSTGRES_CONTAINER="${BACKUP_POSTGRES_CONTAINER:-omniva-$ENVIRONMENT-postgres-1}"
FILES_VOLUME="${BACKUP_FILES_VOLUME:-omniva-${ENVIRONMENT}_files}"
DATABASE_USER=omniva
DATABASE_NAME=omniva

# A backup whose size is outside this range of the last one raises an alert: a dump far smaller
# than yesterday's may have lost data, one far larger may be filling the disk and the free 10 GB.
MIN_PERCENT_OF_LAST=50
MAX_PERCENT_OF_LAST=300
# Below this, sizes are too small to compare: a young database doubles from one night to the next.
MIN_COMPARED_BYTES=1048576
# The monthly drill is overdue after this long without a pass. GitHub switches scheduled
# workflows off after 60 days without repository activity, and Sentry cannot see that.
DRILL_OVERDUE_DAYS=40

STEP=start
CHECK_IN_ID=''
SCRATCH=''
PSQL_PID=''

cleanup() {
  local status=$?
  trap - EXIT
  if [ -n "$PSQL_PID" ]; then kill "$PSQL_PID" 2>/dev/null || true; fi
  # The encrypted artifacts and the S3 credentials file are removed whatever happened.
  [ -z "$SCRATCH" ] || rm -rf "$SCRATCH"
  if [ "$status" -ne 0 ]; then
    sentry_alert backup.failed "{\"step\":\"$STEP\"}"
    sentry_checkin error "$CHECK_IN_ID"
    log "FAILED at step: $STEP"
  fi
  exit "$status"
}

# ── The snapshot session ─────────────────────────────────────────────────────────────────────
# One psql session stays open in a REPEATABLE READ transaction while pg_dump, which runs in
# another, reads the snapshot that session exported. Both see the same instant.

# ask STATEMENT: sends one statement to the session and prints its output.
ask() {
  printf '%s\n\\echo __DONE__\n' "$1" >&"${SESSION[1]}"
  local line
  while IFS= read -r line <&"${SESSION[0]}"; do
    [ "$line" != __DONE__ ] || return 0
    printf '%s\n' "$line"
  done
  return 1 # the session ended before it answered
}

start_snapshot_session() {
  coproc SESSION {
    docker exec -i "$POSTGRES_CONTAINER" psql -U "$DATABASE_USER" -d "$DATABASE_NAME" \
      -X -q -A -t -v ON_ERROR_STOP=1
  }
  PSQL_PID=$SESSION_PID
  ask 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;' >/dev/null
  SNAPSHOT=$(ask 'SELECT pg_export_snapshot();')
  [[ "$SNAPSHOT" =~ ^[0-9A-F-]+$ ]] || die "the database gave no snapshot"
}

# ── Making the artifacts ─────────────────────────────────────────────────────────────────────

ARTIFACT_LINES=()
declare -A ENCRYPTED_BYTES=()

# stage_artifact NAME: encrypts stdin into the work folder as NAME.age and notes its size and
# sha256, the encrypted object's, which is what the bucket holds and the drill checks.
stage_artifact() {
  local name=$1 file="$WORK_DIR/$1.age" bytes sha
  age_encrypt >"$file"
  bytes=$(wc -c <"$file" | tr -d ' ')
  sha=$(sha256sum "$file" | cut -d' ' -f1)
  ENCRYPTED_BYTES[$name]=$bytes
  ARTIFACT_LINES+=("    {\"name\": \"$name\", \"encryptedBytes\": $bytes, \"sha256\": \"$sha\"}")
  log "$name: $bytes bytes encrypted"
}

dump_database() {
  docker exec -i "$POSTGRES_CONTAINER" pg_dump -U "$DATABASE_USER" -d "$DATABASE_NAME" -Fc \
    --snapshot="$SNAPSHOT" | stage_artifact database.dump
}

dump_roles() {
  # The roles the database's grants and policies name (omniva_app, omniva_measurement). Without
  # passwords: a restore into a new server makes its own.
  docker exec -i "$POSTGRES_CONTAINER" pg_dumpall -U "$DATABASE_USER" --roles-only --no-role-passwords |
    stage_artifact roles.sql
}

archive_files() {
  # tar's verbose listing goes to stderr when the archive goes to stdout; its lines are the
  # entries the archive holds, counted in the same pass that makes it. "tar:" lines are warnings.
  docker run --rm --user 0 --entrypoint tar -v "$FILES_VOLUME:/data:ro" "$TAR_IMAGE" \
    -cvf - -C /data . 2>"$SCRATCH/files.list" | stage_artifact files.tar
  FILE_ENTRIES=$(grep -vc '^tar:' "$SCRATCH/files.list" || true)
  log "files.tar: $FILE_ENTRIES entries"
}

# ── The manifest ─────────────────────────────────────────────────────────────────────────────

# table names and migration names are made of [a-z0-9_], and must be, to be written as they are.
safe_name() {
  [[ "$1" =~ ^[A-Za-z0-9_]+$ ]] || die "an unexpected character in a table or migration name"
}

write_manifest() {
  local tables table count migrations migration out="$SCRATCH/$MANIFEST_NAME" i
  tables=$(ask "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;")
  migrations=$(ask 'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name;')
  {
    printf '{\n  "version": 1,\n  "createdAt": "%s",\n  "release": "%s",\n' "$CREATED_AT" "$RELEASE"
    printf '  "artifacts": [\n'
    for ((i = 0; i < ${#ARTIFACT_LINES[@]}; i++)); do
      printf '%s%s\n' "${ARTIFACT_LINES[$i]}" "$([ "$i" -lt $((${#ARTIFACT_LINES[@]} - 1)) ] && echo ,)"
    done
    printf '  ],\n  "migrations": [\n'
    local first=true
    while IFS= read -r migration; do
      [ -n "$migration" ] || continue
      safe_name "$migration"
      $first || printf ',\n'
      first=false
      printf '    "%s"' "$migration"
    done <<<"$migrations"
    printf '\n  ],\n  "rows": {\n'
    first=true
    while IFS= read -r table; do
      [ -n "$table" ] || continue
      safe_name "$table"
      count=$(ask "SELECT count(*) FROM \"$table\";")
      [[ "$count" =~ ^[0-9]+$ ]] || die "could not count a table"
      $first || printf ',\n'
      first=false
      printf '    "%s": %s' "$table" "$count"
    done <<<"$tables"
    printf '\n  },\n  "files": {"entries": %s}\n}\n' "$FILE_ENTRIES"
  } >"$out"
  ask 'COMMIT;' >/dev/null
  stage_artifact "$MANIFEST_NAME" <"$out"
  rm -f "$out"
}

# ── Checks after the artifacts exist ─────────────────────────────────────────────────────────

# size_check NAME: alerts when NAME's size is far from the last backup's, and remembers it.
size_check() {
  local name=$1 now=${ENCRYPTED_BYTES[$1]} last
  last=$(sed -n "s/^$name=//p" "$STATE_DIR/last-sizes" 2>/dev/null | tail -n 1 || true)
  [[ "$last" =~ ^[0-9]+$ ]] || return 0
  if [ "$now" -lt "$MIN_COMPARED_BYTES" ] && [ "$last" -lt "$MIN_COMPARED_BYTES" ]; then return 0; fi
  if [ $((now * 100)) -lt $((last * MIN_PERCENT_OF_LAST)) ]; then
    sentry_alert backup.size-anomaly "{\"artifact\":\"$name\",\"change\":\"smaller\",\"bytes\":$now,\"lastBytes\":$last}"
  elif [ $((now * 100)) -gt $((last * MAX_PERCENT_OF_LAST)) ]; then
    sentry_alert backup.size-anomaly "{\"artifact\":\"$name\",\"change\":\"larger\",\"bytes\":$now,\"lastBytes\":$last}"
  fi
}

remember_sizes() {
  local name
  : >"$STATE_DIR/last-sizes.new"
  for name in database.dump roles.sql files.tar; do
    printf '%s=%s\n' "$name" "${ENCRYPTED_BYTES[$name]}" >>"$STATE_DIR/last-sizes.new"
  done
  mv "$STATE_DIR/last-sizes.new" "$STATE_DIR/last-sizes"
}

# The drill writes last-drill-ok when it passes. Overdue: it has not, in too long.
drill_overdue_check() {
  local now since last
  now=$(date +%s)
  [ -f "$STATE_DIR/started-at" ] || printf '%s\n' "$now" >"$STATE_DIR/started-at"
  since=$(cat "$STATE_DIR/started-at")
  last=$(cat "$STATE_DIR/last-drill-ok" 2>/dev/null || echo 0)
  [ "$last" -gt "$since" ] && since=$last
  if [ $((now - since)) -gt $((DRILL_OVERDUE_DAYS * 86400)) ]; then
    sentry_alert restore-drill.overdue "{\"daysSincePass\":$(((now - since) / 86400))}"
  fi
}

main() {
  [ -f "$PRODUCTION_ENV_FILE" ] || die "$PRODUCTION_ENV_FILE does not exist: there is nothing to back up"
  install -d -m 0700 "$BACKUP_DIR" "$STATE_DIR"
  exec 9>"$STATE_DIR/backup.lock"
  flock -n 9 || die "another backup is running"

  sentry_setup "$PRODUCTION_ENV_FILE"
  CHECK_IN_ID=$(new_uuid)
  trap cleanup EXIT
  sentry_checkin in_progress "$CHECK_IN_ID"

  STEP=settings
  load_backup_settings
  RELEASE=$(tr -d '[:space:]' <"$ROOT/$ENVIRONMENT/current-tag" 2>/dev/null || true)
  [ -n "$RELEASE" ] || die "$ROOT/$ENVIRONMENT/current-tag is empty: no release has been deployed"
  TAR_IMAGE="${BACKUP_TAR_IMAGE:-${OMNIVA_IMAGE_REGISTRY:-ghcr.io/mohaned178}/omniva-api:$RELEASE}"
  CREATED_AT=$(date -u +%Y-%m-%dT%H:%M:%S.000Z)
  STAMP=$(date -u +%Y-%m-%dT%H%M%SZ)
  SCRATCH=$(mktemp -d "$BACKUP_DIR/work.XXXXXX")
  WORK_DIR="$SCRATCH/artifacts"
  mkdir -m 700 "$WORK_DIR"
  RCLONE_ENV_FILE="$SCRATCH/rclone.env"
  write_rclone_env "$RCLONE_ENV_FILE"
  log "backing up $ENVIRONMENT ($RELEASE) as $STAMP"

  STEP=snapshot
  start_snapshot_session
  STEP=database
  dump_database
  STEP=roles
  dump_roles
  STEP=files
  archive_files
  STEP=manifest
  write_manifest

  STEP=upload
  local name target
  target="$(remote "$BACKUP_PREFIX/$STAMP")"
  for name in database.dump roles.sql files.tar "$MANIFEST_NAME"; do
    # The manifest is last: until it is there, this folder is not a backup.
    run_rclone copyto "/work/$name.age" "$target/$name.age"
  done
  run_rclone check /work "$target" --one-way --size-only >/dev/null
  log "uploaded to $BACKUP_PREFIX/$STAMP"

  STEP=checks
  for name in database.dump roles.sql files.tar; do size_check "$name"; done
  remember_sizes
  drill_overdue_check

  STEP=prune
  if ! run_rclone delete "$(remote "$BACKUP_PREFIX")" --min-age "${RETENTION_DAYS}d"; then
    # The backup itself is safe; backups past the window are not gone, which breaks the promise
    # made to people who deleted their data. The bucket's lifecycle rule is the second line.
    sentry_alert backup.prune-failed "{\"retentionDays\":$RETENTION_DAYS}"
  fi

  STEP='done'
  trap - EXIT
  [ -z "$SCRATCH" ] || rm -rf "$SCRATCH"
  [ -z "$PSQL_PID" ] || kill "$PSQL_PID" 2>/dev/null || true
  sentry_checkin ok "$CHECK_IN_ID"
  log "done: $STAMP"
}

main "$@"
