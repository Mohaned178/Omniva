#!/usr/bin/env bash
#
# Warns the operators when the server or the free plans it lives on are filling up (spec,
# Operations): disk use over 80% on / and on Docker's data root, and Cloudflare R2's storage
# over 80% of the free 10 GB. A warning is an error event in Sentry, an "OperationalAlert" like
# the ones the API and the worker raise, so the same alert rule emails it. It carries numbers
# and names of mounts and buckets only, never user content.
#
# server-setup.sh installs a systemd timer that runs this every hour. Run it by hand to see:
#   sudo ./check-capacity.sh            prints one line per check, alerts where one is over
#   DRY_RUN=true ./check-capacity.sh    prints the alerts instead of sending them
#
# Settings (environment variables, all optional):
#   OMNIVA_ROOT            where the server keeps its files, default /srv/omniva
#   ALERT_PERCENT          the share that raises an alert, default 80
#   R2_FREE_BYTES          what R2's free plan holds, default 10000000000 (10 GB)
#   SENTRY_ENV_FILE        the .env file whose SENTRY_DSN receives the alerts,
#                          default $OMNIVA_ROOT/production/.env
#   R2_ENV_FILES           space-separated .env files, each naming one R2 bucket and its keys:
#                          FILE_STORAGE_ENDPOINT, FILE_STORAGE_BUCKET, FILE_STORAGE_ACCESS_KEY_ID
#                          and FILE_STORAGE_SECRET_ACCESS_KEY (the app's files), or the same
#                          four with the prefix BACKUP_S3_ (the backups, backup.env). Default:
#                          production/.env, staging/.env and backup/backup.env under OMNIVA_ROOT.
#                          A file with no bucket in it (the disk driver) is skipped.
#   RCLONE_IMAGE           the image that measures a bucket, default rclone/rclone:1.68.2

set -uo pipefail

OMNIVA_ROOT=${OMNIVA_ROOT:-/srv/omniva}
ALERT_PERCENT=${ALERT_PERCENT:-80}
R2_FREE_BYTES=${R2_FREE_BYTES:-10000000000}
SENTRY_ENV_FILE=${SENTRY_ENV_FILE:-$OMNIVA_ROOT/production/.env}
R2_ENV_FILES=${R2_ENV_FILES:-$OMNIVA_ROOT/production/.env $OMNIVA_ROOT/staging/.env $OMNIVA_ROOT/backup/backup.env}
RCLONE_IMAGE=${RCLONE_IMAGE:-rclone/rclone:1.68.2}
DRY_RUN=${DRY_RUN:-false}

alerts=0

# env_value FILE NAME: the value NAME has in a .env file, without quotes; empty when unset.
# The file is read, never sourced, so nothing in it runs.
env_value() {
  [ -r "$1" ] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d "\"'\r"
}

# json_escape TEXT: TEXT as the inside of a JSON string.
json_escape() {
  local text=$1
  text=${text//\\/\\\\}
  text=${text//\"/\\\"}
  printf '%s' "$text"
}

# alert NAME DETAILS_JSON: a Sentry error event in the shape the API's alerts have, sent with
# curl to the envelope address the DSN names. Numbers and names of mounts and buckets only.
alert() {
  local name=$1 details=$2 dsn key host project environment id now event
  alerts=$((alerts + 1))
  echo "ALERT $name $details"
  if [ "$DRY_RUN" = true ]; then return 0; fi
  dsn=$(env_value "$SENTRY_ENV_FILE" SENTRY_DSN)
  if [ -z "$dsn" ]; then
    echo "  no SENTRY_DSN in $SENTRY_ENV_FILE: the alert was only printed" >&2
    return 0
  fi
  # https://KEY@HOST/PROJECT
  key=${dsn#*://}
  key=${key%%@*}
  host=${dsn#*@}
  host=${host%%/*}
  project=${dsn##*/}
  environment=$(env_value "$SENTRY_ENV_FILE" OMNIVA_ENVIRONMENT)
  id=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
  now=$(date +%s)
  # The message groups like the API's: the alert's name, with no numbers in the fingerprint.
  event=$(printf '{"event_id":"%s","timestamp":%s,"platform":"other","level":"error","environment":"%s","logger":"capacity","tags":{"context":"OperationalAlert"},"fingerprint":["OperationalAlert","%s"],"exception":{"values":[{"type":"OperationalAlert","value":"%s %s"}]}}' \
    "$id" "$now" "$(json_escape "${environment:-production}")" "$name" "$name" "$(json_escape "$details")")
  if ! printf '{"event_id":"%s"}\n{"type":"event"}\n%s\n' "$id" "$event" |
    curl -fsS --max-time 20 -X POST "https://$host/api/$project/envelope/" \
      -H "X-Sentry-Auth: Sentry sentry_version=7, sentry_key=$key, sentry_client=omniva-capacity/1" \
      -H 'Content-Type: application/x-sentry-envelope' --data-binary @- >/dev/null; then
    echo "  the alert did not reach Sentry" >&2
  fi
}

# check_disk LABEL PATH: used share of the file system that holds PATH.
check_disk() {
  local label=$1 path=$2 used
  used=$(df -P "$path" 2>/dev/null | awk 'NR == 2 { gsub("%", "", $5); print $5 }')
  if [ -z "$used" ]; then
    echo "disk $label: could not be read" >&2
    return 0
  fi
  echo "disk $label: ${used}% used"
  if [ "$used" -ge "$ALERT_PERCENT" ]; then
    alert capacity.disk-near "{\"mount\":\"$label\",\"usedPercent\":$used,\"alertAtPercent\":$ALERT_PERCENT}"
  fi
}

# bucket_bytes ENV_FILE PREFIX: bytes one R2 bucket holds, measured by rclone in a container;
# prints nothing when the file names no bucket. The keys reach the container by name, never
# on a command line.
bucket_bytes() {
  local file=$1 prefix=$2 endpoint bucket size
  endpoint=$(env_value "$file" "${prefix}ENDPOINT")
  bucket=$(env_value "$file" "${prefix}BUCKET")
  [ -n "$endpoint" ] && [ -n "$bucket" ] || return 0
  size=$(
    RCLONE_S3_PROVIDER=Cloudflare RCLONE_S3_ENDPOINT=$endpoint \
      RCLONE_S3_ACCESS_KEY_ID=$(env_value "$file" "${prefix}ACCESS_KEY_ID") \
      RCLONE_S3_SECRET_ACCESS_KEY=$(env_value "$file" "${prefix}SECRET_ACCESS_KEY") \
      docker run --rm -e RCLONE_S3_PROVIDER -e RCLONE_S3_ENDPOINT -e RCLONE_S3_ACCESS_KEY_ID \
      -e RCLONE_S3_SECRET_ACCESS_KEY "$RCLONE_IMAGE" size --json ":s3:$bucket" 2>/dev/null
  ) || return 1
  sed -n 's/.*"bytes": *\([0-9][0-9]*\).*/\1/p' <<<"$size"
}

check_r2() {
  local total=0 measured=false file prefix bytes
  for file in $R2_ENV_FILES; do
    [ -r "$file" ] || continue
    for prefix in FILE_STORAGE_ BACKUP_S3_; do
      # One file may hold both sets; a set with no bucket is skipped inside bucket_bytes.
      [ -n "$(env_value "$file" "${prefix}BUCKET")" ] || continue
      if ! bytes=$(bucket_bytes "$file" "$prefix") || [ -z "$bytes" ]; then
        echo "R2: could not measure the bucket in $file" >&2
        continue
      fi
      total=$((total + bytes))
      measured=true
    done
  done
  if [ "$measured" != true ]; then
    echo "R2: no bucket to measure"
    return 0
  fi
  local percent=$((total * 100 / R2_FREE_BYTES))
  echo "R2: ${percent}% of the free storage used"
  if [ "$percent" -ge "$ALERT_PERCENT" ]; then
    alert capacity.r2-near "{\"usedBytes\":$total,\"freeBytes\":$R2_FREE_BYTES,\"usedPercent\":$percent,\"alertAtPercent\":$ALERT_PERCENT}"
  fi
}

main() {
  check_disk / /
  local docker_root
  docker_root=$(docker info --format '{{.DockerRootDir}}' 2>/dev/null || true)
  if [ -n "$docker_root" ]; then check_disk docker "$docker_root"; fi
  check_r2
  if [ "$alerts" -gt 0 ]; then echo "$alerts alert(s) raised"; fi
  return 0
}

# Sourced rather than run (to test one step), nothing starts.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
