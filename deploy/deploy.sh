#!/usr/bin/env bash
# Deploys one commit of Omniva to one environment, on the server, as the `omniva` user.
#
#   deploy.sh <staging|production> <40-character commit SHA>
#
# Called over SSH by .github/workflows/deploy.yml, after it has copied deploy/ to /srv/omniva.
# Order: remember the current tag, pull the new images, run the migrations, restart the
# services, then wait until /v1/health reports that commit with the database, Redis and the
# worker up. If the wait fails, go back to the previous tag. The migrations are not undone:
# they are expand-contract, so the previous code still works against the new schema.
#
# Settings, all optional:
#   SITE_URL              The environment's public address. Default: WEB_ORIGIN in its .env file.
#   OMNIVA_ROOT           Where the deploy files live. Default: /srv/omniva.
#   HEALTH_TIMEOUT        Seconds to wait for a healthy answer. Default: 300.
#   HEALTH_INTERVAL       Seconds between two checks. Default: 5.
set -euo pipefail

ROOT="${OMNIVA_ROOT:-/srv/omniva}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-300}"
HEALTH_INTERVAL="${HEALTH_INTERVAL:-5}"

log() { printf '%s deploy: %s\n' "$(date -u +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*"; exit 1; }

[ "$#" -eq 2 ] || die "usage: deploy.sh <staging|production> <sha>"
ENVIRONMENT="$1"
SHA="$2"
case "$ENVIRONMENT" in staging | production) ;; *) die "environment must be staging or production, not '$ENVIRONMENT'" ;; esac
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || die "give the full 40-character SHA, not '$SHA'"

ENV_DIR="$ROOT/$ENVIRONMENT"
ENV_FILE="$ENV_DIR/.env"
CURRENT_FILE="$ENV_DIR/current-tag"
PREVIOUS_FILE="$ENV_DIR/previous-tag"
[ -f "$ENV_FILE" ] || die "$ENV_FILE does not exist: set the environment up first"
ENV_FILE_ENVIRONMENT="$(sed -n 's/^OMNIVA_ENVIRONMENT=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'\r")"
[ "$ENV_FILE_ENVIRONMENT" = "$ENVIRONMENT" ] ||
  die "$ENV_FILE says OMNIVA_ENVIRONMENT=$ENV_FILE_ENVIRONMENT, not $ENVIRONMENT: refusing to deploy into the wrong environment"

if [ -z "${SITE_URL:-}" ]; then
  SITE_URL="$(sed -n 's/^WEB_ORIGIN=//p' "$ENV_FILE" | tail -n 1 | tr -d "\"'\r")"
fi
[ -n "$SITE_URL" ] || die "SITE_URL is not set and $ENV_FILE has no WEB_ORIGIN"
SITE_URL="${SITE_URL%/}"

cd "$ROOT"

compose() {
  docker compose -p "omniva-$ENVIRONMENT" --env-file "$ENV_FILE" -f "$ROOT/compose.production.yml" "$@"
}

# Starts every service at one tag. OMNIVA_RELEASE is what /v1/health reports back.
start_tag() {
  export OMNIVA_IMAGE_TAG="$1"
  export OMNIVA_RELEASE="$1"
  compose up -d --remove-orphans
}

# The compact JSON the API sends, read without needing jq on the server.
json_string() {
  printf '%s' "$2" | tr -d '\n' | sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p"
}

# Succeeds when the API answers healthy and names the wanted commit.
is_healthy() {
  local want="$1" report component
  report="$(curl --silent --fail --max-time 10 "$SITE_URL/v1/health" 2>/dev/null)" || return 1
  [ "$(json_string status "$report")" = "ok" ] || return 1
  [ "$(json_string release "$report")" = "$want" ] || return 1
  for component in database redis worker; do
    [ "$(json_string "$component" "$report")" = "up" ] || return 1
  done
}

wait_healthy() {
  local want="$1" waited=0
  log "waiting up to ${HEALTH_TIMEOUT}s for $SITE_URL/v1/health to report $want with the database, Redis and worker up"
  until is_healthy "$want"; do
    if [ "$waited" -ge "$HEALTH_TIMEOUT" ]; then
      return 1
    fi
    sleep "$HEALTH_INTERVAL"
    waited=$((waited + HEALTH_INTERVAL))
  done
  log "healthy after about ${waited}s"
}

previous=""
[ -f "$CURRENT_FILE" ] && previous="$(tr -d '[:space:]' <"$CURRENT_FILE")"
if [ -n "$previous" ]; then
  printf '%s\n' "$previous" >"$PREVIOUS_FILE"
  log "$ENVIRONMENT currently runs $previous"
else
  log "first deploy of $ENVIRONMENT: there is no previous tag to roll back to"
fi

export OMNIVA_IMAGE_TAG="$SHA"
export OMNIVA_RELEASE="$SHA"

log "pulling the images for $SHA"
compose pull

# A failure here changes nothing that is running, so there is nothing to roll back.
log "running the migrations"
compose --profile tools run --rm migrate

log "restarting the services at $SHA"
if start_tag "$SHA" && wait_healthy "$SHA"; then
  printf '%s\n' "$SHA" >"$CURRENT_FILE"
  log "$ENVIRONMENT now runs $SHA"
  docker image prune --all --force --filter "until=168h" >/dev/null 2>&1 || true
  exit 0
fi

log "the deploy of $SHA did not become healthy"
if [ -z "$previous" ] || [ "$previous" = "$SHA" ]; then
  log "there is no earlier release to go back to; the services are left as they are"
  exit 1
fi

log "rolling back to $previous (the migrations stay: they are expand-contract)"
if start_tag "$previous" && wait_healthy "$previous"; then
  log "rolled back: $ENVIRONMENT runs $previous again"
else
  log "ERROR: the rollback to $previous is not healthy either; look at the services by hand"
fi
exit 1
