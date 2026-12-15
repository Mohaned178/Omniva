#!/usr/bin/env bash
#
# Turns a fresh Ubuntu 24.04 ARM server (Oracle Cloud Always Free, ADR 0023) into an Omniva
# server. Safe to run again: each step checks what is already done and changes only what differs.
#
#   sudo ./server-setup.sh
#   sudo DEPLOY_PUBLIC_KEY="ssh-ed25519 AAAA… github-deploy" ./server-setup.sh
#
# What it sets up:
#   - Docker, from Docker's own apt repository, logging to the journal
#   - the journal keeps 30 days of logs, and no more than JOURNAL_MAX_USE of disk
#   - an hourly capacity check (check-capacity.sh): disk and R2 over 80% alert through Sentry
#   - the firewall: ufw allows 22, 80 and 443 (Oracle's security list is set in its console)
#   - unattended security upgrades
#   - fail2ban for SSH, and SSH by key only, root login off
#   - a swap file
#   - the `omniva` user (in the docker group) and /srv/omniva
#   - age, the restore drill's own key, and the nightly backup timer (backup.sh), which is
#     switched on once /srv/omniva/backup/backup.env has no placeholder left
#
# It never creates a secret. It prints what is left for you to do when it finishes.
#
# Settings (environment variables, all optional):
#   DEPLOY_PUBLIC_KEY   the PUBLIC half of the deploy key GitHub Actions connects with
#   OMNIVA_SWAP_SIZE    swap file size, default 4G
#   OMNIVA_JOURNAL_MAX_USE  the most disk the journal (every log) may use, default 2G. Past it the
#                       oldest logs go, even if they are under 30 days old.
#   OMNIVA_AUTO_REBOOT  "true" to let unattended-upgrades reboot at 04:30 when a kernel update
#                       needs it. Default "false": reboot by hand (the runbook says when), so
#                       the server never goes down at a moment you did not choose.

set -euo pipefail

OMNIVA_USER=omniva
OMNIVA_HOME_DIR=/srv/omniva
SWAP_FILE=/swapfile
SWAP_SIZE=${OMNIVA_SWAP_SIZE:-4G}
AUTO_REBOOT=${OMNIVA_AUTO_REBOOT:-false}
JOURNAL_MAX_USE=${OMNIVA_JOURNAL_MAX_USE:-2G}
SOURCE_DIR=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)

# Things you still have to do, printed at the end.
PENDING=()

log() { printf '\n==> %s\n' "$*"; }
note() { printf '    %s\n' "$*"; }
warn() { printf '    WARNING: %s\n' "$*" >&2; }

# write_file PATH MODE: writes stdin to PATH when it differs. Returns 0 if it changed the file,
# 1 if it was already right, so a caller reloads a service only when something changed.
write_file() {
  local path=$1 mode=$2 tmp
  tmp=$(mktemp)
  cat >"$tmp"
  if [ -f "$path" ] && cmp -s "$tmp" "$path"; then
    rm -f "$tmp"
    chmod "$mode" "$path"
    return 1
  fi
  install -m "$mode" "$tmp" "$path"
  rm -f "$tmp"
  return 0
}

# has_key USER: the user has at least one public key that lets them in over SSH.
has_key() {
  local home
  home=$(getent passwd "$1" | cut -d: -f6) || return 1
  [ -n "$home" ] && [ -s "$home/.ssh/authorized_keys" ] &&
    grep -qE '^(ssh-|ecdsa-|sk-)' "$home/.ssh/authorized_keys"
}

check_system() {
  log "Checking the system"
  if [ "$(id -u)" -ne 0 ]; then
    echo "Run this as root: sudo $0" >&2
    exit 1
  fi
  # shellcheck disable=SC1091
  . /etc/os-release
  if [ "${ID:-}" != "ubuntu" ] || [ "${VERSION_ID:-}" != "24.04" ]; then
    warn "built and checked for Ubuntu 24.04, this is ${PRETTY_NAME:-unknown}; carrying on"
  fi
  note "architecture: $(dpkg --print-architecture)"
}

install_packages() {
  log "Installing base packages"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl gnupg ufw fail2ban unattended-upgrades \
    apt-listchanges iptables-persistent age >/dev/null
}

install_docker() {
  log "Docker"
  install -m 0755 -d /etc/apt/keyrings
  if [ ! -s /etc/apt/keyrings/docker.asc ]; then
    curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
  fi
  local arch codename
  arch=$(dpkg --print-architecture)
  # shellcheck disable=SC1091
  codename=$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")
  if write_file /etc/apt/sources.list.d/docker.sources 0644 <<EOF; then
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: ${codename}
Components: stable
Architectures: ${arch}
Signed-By: /etc/apt/keyrings/docker.asc
EOF
    apt-get update -qq
  fi
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-ce docker-ce-cli containerd.io \
    docker-buildx-plugin docker-compose-plugin >/dev/null

  # Every container's output goes to the host's journal, whatever its compose file says. The
  # journal keeps it 30 days (setup_journal), which json-file's count of files cannot promise.
  local restart_docker=false
  if write_file /etc/docker/daemon.json 0644 <<'EOF'; then
{
  "log-driver": "journald",
  "log-opts": { "tag": "{{.Name}}" }
}
EOF
    restart_docker=true
  fi
  systemctl enable --now docker >/dev/null 2>&1
  if [ "$restart_docker" = true ]; then
    note "applying the log settings"
    systemctl restart docker
  fi

  # The network Caddy shares with each environment (compose.edge.yml, compose.production.yml).
  if ! docker network inspect omniva-edge >/dev/null 2>&1; then
    docker network create omniva-edge >/dev/null
    note "created the docker network omniva-edge"
  fi
  note "$(docker --version); $(docker compose version)"
}

# The journal keeps every log (the containers', Caddy's access log, the system's) for 30 days
# (spec, Operations), kept on disk across reboots, within a size that cannot fill it. The
# containers log IDs and technical detail only, never user content (CODING_STANDARDS §7).
setup_journal() {
  log "Logs: kept 30 days in the journal"
  install -d -m 2755 /var/log/journal
  install -d -m 0755 /etc/systemd/journald.conf.d
  if write_file /etc/systemd/journald.conf.d/omniva.conf 0644 <<EOF; then
[Journal]
Storage=persistent
MaxRetentionSec=30day
SystemMaxUse=${JOURNAL_MAX_USE}
EOF
    systemctl restart systemd-journald
    note "journald keeps 30 days, at most ${JOURNAL_MAX_USE}"
  fi
}

create_user_and_directories() {
  log "The ${OMNIVA_USER} user and ${OMNIVA_HOME_DIR}"
  if ! id "$OMNIVA_USER" >/dev/null 2>&1; then
    # No password is set, so the account cannot be signed in to by password at all.
    useradd --create-home --shell /bin/bash "$OMNIVA_USER"
    note "created the user"
  fi
  # Membership of the docker group is root on this machine: the deploy key is as powerful as a
  # root key. Keep it only in GitHub's environment secrets.
  usermod -aG docker "$OMNIVA_USER"

  local ssh_dir="/home/${OMNIVA_USER}/.ssh"
  install -d -m 0700 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$ssh_dir"
  if [ ! -f "$ssh_dir/authorized_keys" ]; then
    install -m 0600 -o "$OMNIVA_USER" -g "$OMNIVA_USER" /dev/null "$ssh_dir/authorized_keys"
  fi
  chmod 0600 "$ssh_dir/authorized_keys"
  chown "$OMNIVA_USER:$OMNIVA_USER" "$ssh_dir/authorized_keys"
  if [ -n "${DEPLOY_PUBLIC_KEY:-}" ]; then
    case "$DEPLOY_PUBLIC_KEY" in
      ssh-* | ecdsa-* | sk-*)
        if ! grep -qxF "$DEPLOY_PUBLIC_KEY" "$ssh_dir/authorized_keys"; then
          printf '%s\n' "$DEPLOY_PUBLIC_KEY" >>"$ssh_dir/authorized_keys"
          note "added the deploy key"
        fi
        ;;
      *) warn "DEPLOY_PUBLIC_KEY is not a public key; ignored" ;;
    esac
  fi
  if ! has_key "$OMNIVA_USER"; then
    PENDING+=("Add the deploy key's PUBLIC half to ${ssh_dir}/authorized_keys (or run this script again with DEPLOY_PUBLIC_KEY=...), so GitHub Actions can deploy.")
  fi

  install -d -m 0750 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$OMNIVA_HOME_DIR"
  local environment
  for environment in production staging; do
    install -d -m 0700 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$OMNIVA_HOME_DIR/$environment"
  done
}

# Puts the deploy files this script sits beside into /srv/omniva, as a deploy would (GitHub
# Actions copies deploy/ there on every deploy), and starts each secrets file from its example,
# mode 600, so it is never readable by others while you fill it in. A secrets file that exists
# is never touched.
install_deploy_files() {
  log "Deploy files in ${OMNIVA_HOME_DIR}"
  local file
  for file in compose.production.yml compose.edge.yml Caddyfile .env.production.example \
    edge.env.example deploy.sh server-setup.sh check-capacity.sh backup.sh restore-drill.sh \
    backup-lib.sh; do
    if [ -f "$SOURCE_DIR/$file" ]; then
      install -m 0640 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$SOURCE_DIR/$file" "$OMNIVA_HOME_DIR/$file"
    fi
  done
  chmod 0750 "$OMNIVA_HOME_DIR"/*.sh 2>/dev/null || true

  # path:example:environment. The environment's name is written in when the file is made, so
  # staging can never start out as production: the two would share network names and traffic.
  local target missing=false
  for target in "$OMNIVA_HOME_DIR/production/.env:.env.production.example:production" \
    "$OMNIVA_HOME_DIR/staging/.env:.env.production.example:staging" \
    "$OMNIVA_HOME_DIR/edge.env:edge.env.example:"; do
    local path example environment
    IFS=: read -r path example environment <<<"$target"
    if [ -e "$path" ]; then
      chmod 0600 "$path"
      chown "$OMNIVA_USER:$OMNIVA_USER" "$path"
    elif [ -f "$SOURCE_DIR/$example" ]; then
      install -m 0600 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$SOURCE_DIR/$example" "$path"
      if [ -n "$environment" ]; then
        sed -i "s/^OMNIVA_ENVIRONMENT=.*/OMNIVA_ENVIRONMENT=$environment/" "$path"
        chown "$OMNIVA_USER:$OMNIVA_USER" "$path"
        chmod 0600 "$path"
      fi
      note "created $path from $example"
      missing=true
    else
      PENDING+=("Create $path from $example (mode 600, owner $OMNIVA_USER).")
    fi
  done
  if [ "$missing" = true ] || grep -qs 'replace-with\|your-omniva\|example.com' "$OMNIVA_HOME_DIR"/*/.env "$OMNIVA_HOME_DIR/edge.env"; then
    PENDING+=("Fill in ${OMNIVA_HOME_DIR}/production/.env, ${OMNIVA_HOME_DIR}/staging/.env and ${OMNIVA_HOME_DIR}/edge.env: each placeholder says how to make its value. Staging gets its own secrets.")
  fi
}

# Checks the disk and R2 every hour (check-capacity.sh); each one over 80% is a Sentry alert.
# Persistent, so a check missed while the server was down runs when it is up again.
setup_capacity_check() {
  log "Hourly capacity check"
  local changed=false
  if write_file /etc/systemd/system/omniva-capacity.service 0644 <<EOF; then
[Unit]
Description=Omniva capacity check (disk and R2 over 80% alert through Sentry)
After=docker.service

[Service]
Type=oneshot
ExecStart=${OMNIVA_HOME_DIR}/check-capacity.sh
EOF
    changed=true
  fi
  if write_file /etc/systemd/system/omniva-capacity.timer 0644 <<'EOF'; then
[Unit]
Description=Omniva capacity check, every hour

[Timer]
OnCalendar=hourly
RandomizedDelaySec=300
Persistent=true

[Install]
WantedBy=timers.target
EOF
    changed=true
  fi
  if [ "$changed" = true ]; then systemctl daemon-reload; fi
  systemctl enable --now omniva-capacity.timer >/dev/null 2>&1
  note "runs every hour; look at it with: journalctl -u omniva-capacity.service"
}

# The nightly backup and the monthly restore drill (backup.sh, restore-drill.sh; ADR 0023).
# Makes the backup folder, the drill's own age key (its private half never leaves the server)
# and backup.env, and installs the systemd timer. The timer is switched on only when backup.env
# has no placeholder left, so a half-set-up server does not fail every night; run this script
# again after filling it in.
setup_backups() {
  log "Backups (age, the drill key, the nightly timer)"
  local backup_dir="$OMNIVA_HOME_DIR/backup" env_file="$OMNIVA_HOME_DIR/backup/backup.env"
  install -d -m 0700 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$backup_dir" "$backup_dir/state"

  if [ ! -s "$backup_dir/drill.key" ]; then
    # age-keygen refuses to overwrite a key. Made as the omniva user, mode 600.
    rm -f "$backup_dir/drill.key"
    runuser -u "$OMNIVA_USER" -- age-keygen -o "$backup_dir/drill.key" 2>/dev/null
    note "made the drill key $backup_dir/drill.key (mode 600): the monthly drill decrypts with it"
  fi
  chmod 0600 "$backup_dir/drill.key"
  chown "$OMNIVA_USER:$OMNIVA_USER" "$backup_dir/drill.key"

  if [ ! -e "$env_file" ]; then
    if [ -f "$SOURCE_DIR/backup.env.example" ]; then
      install -m 0600 -o "$OMNIVA_USER" -g "$OMNIVA_USER" "$SOURCE_DIR/backup.env.example" "$env_file"
      note "created $env_file from backup.env.example"
    else
      PENDING+=("Create $env_file from backup.env.example (mode 600, owner $OMNIVA_USER).")
    fi
  fi
  if [ -f "$env_file" ]; then
    chmod 0600 "$env_file"
    chown "$OMNIVA_USER:$OMNIVA_USER" "$env_file"
    # The drill's PUBLIC key, written in so you do not have to copy it.
    local drill_public
    drill_public=$(age-keygen -y "$backup_dir/drill.key")
    if grep -q '^BACKUP_AGE_DRILL_RECIPIENT=' "$env_file"; then
      sed -i "s|^BACKUP_AGE_DRILL_RECIPIENT=.*|BACKUP_AGE_DRILL_RECIPIENT=$drill_public|" "$env_file"
    else
      printf 'BACKUP_AGE_DRILL_RECIPIENT=%s\n' "$drill_public" >>"$env_file"
    fi
  fi

  local changed=false
  if write_file /etc/systemd/system/omniva-backup.service 0644 <<EOF; then
[Unit]
Description=Omniva nightly backup of production
After=docker.service network-online.target
Wants=network-online.target
Requires=docker.service

[Service]
Type=oneshot
User=$OMNIVA_USER
Group=$OMNIVA_USER
ExecStart=$OMNIVA_HOME_DIR/backup.sh
TimeoutStartSec=90min
Nice=10
IOSchedulingClass=idle
EOF
    changed=true
  fi
  if write_file /etc/systemd/system/omniva-backup.timer 0644 <<EOF; then
[Unit]
Description=Run Omniva's nightly backup at 02:30 UTC

[Timer]
OnCalendar=*-*-* 02:30:00 UTC
# A night the server was off is made up for when it is back on.
Persistent=true

[Install]
WantedBy=timers.target
EOF
    changed=true
  fi
  if [ "$changed" = true ]; then
    systemctl daemon-reload
  fi
  if [ -f "$env_file" ] && ! grep -qs 'replace-with\|example\.com' "$env_file"; then
    systemctl enable --now omniva-backup.timer >/dev/null 2>&1
    note "the nightly backup timer is on"
  else
    systemctl disable --now omniva-backup.timer >/dev/null 2>&1 || true
    PENDING+=("Fill in $env_file (the R2 bucket and token, and YOUR age public key), then run this script again: the nightly backup timer stays off until nothing in that file is a placeholder.")
  fi
}

setup_firewall() {
  log "Firewall (ufw)"
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  # SSH first, so enabling the firewall cannot lock this session out.
  ufw allow 22/tcp >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  local ufw_status
  ufw_status=$(ufw status)
  if ! grep -q '^Status: active' <<<"$ufw_status"; then
    ufw --force enable >/dev/null
    note "enabled"
  fi
  note "allowed: 22, 80, 443 (TCP)"

  # UNVERIFIED on a real Oracle VM. Oracle's Ubuntu images are commonly reported to start with
  # iptables rules that accept SSH and then REJECT everything else (/etc/iptables/rules.v4).
  # Such a REJECT sits in front of any rule ufw adds. If it is there, put accept rules for
  # 80 and 443 before it, and save them. Nothing is flushed, and SSH is left as it is.
  local input_rules
  input_rules=$(iptables -S INPUT 2>/dev/null || true)
  if grep -q -- '-j REJECT --reject-with icmp-host-prohibited' <<<"$input_rules"; then
    local port reject_line
    for port in 80 443; do
      if ! iptables -C INPUT -p tcp --dport "$port" -j ACCEPT 2>/dev/null; then
        reject_line=$(iptables -L INPUT --line-numbers -n | awk '/REJECT/ { print $1; exit }')
        iptables -I INPUT "${reject_line:-1}" -p tcp --dport "$port" -j ACCEPT
        note "iptables: accept TCP $port, ahead of Oracle's REJECT rule"
      fi
    done
    netfilter-persistent save >/dev/null 2>&1 || warn "could not save the iptables rules"
  fi
}

setup_unattended_upgrades() {
  log "Unattended security upgrades"
  write_file /etc/apt/apt.conf.d/20auto-upgrades 0644 <<'EOF' || true
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
  # Ubuntu's own 50unattended-upgrades already limits upgrades to the security pocket; this file
  # only decides about reboots, and sorts after it so it wins.
  if [ "$AUTO_REBOOT" = true ]; then
    write_file /etc/apt/apt.conf.d/52omniva-unattended-upgrades 0644 <<'EOF' || true
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:30";
EOF
    note "reboots at 04:30 when an update needs it"
  else
    write_file /etc/apt/apt.conf.d/52omniva-unattended-upgrades 0644 <<'EOF' || true
Unattended-Upgrade::Automatic-Reboot "false";
EOF
    note "no automatic reboots: reboot by hand when /var/run/reboot-required exists"
  fi
  systemctl enable --now unattended-upgrades >/dev/null 2>&1
}

setup_fail2ban() {
  log "fail2ban for SSH"
  local changed=false
  if write_file /etc/fail2ban/jail.d/omniva-sshd.local 0644 <<'EOF'; then
[sshd]
enabled = true
backend = systemd
maxretry = 5
findtime = 10m
bantime = 1h
EOF
    changed=true
  fi
  systemctl enable --now fail2ban >/dev/null 2>&1
  if [ "$changed" = true ]; then
    systemctl restart fail2ban
  fi
}

# SSH by key only, no root login. It sorts first ("01-"): sshd keeps the first value it reads
# for each setting, and a cloud image's own drop-in (50-cloud-init.conf) may allow passwords.
# Before it turns passwords off, it makes sure a key is in place for the account you are signed
# in as, so you cannot lock yourself out.
harden_ssh() {
  log "SSH: keys only, no root login"
  local login_user=${SUDO_USER:-}
  if [ -z "$login_user" ] || [ "$login_user" = root ]; then
    # Signed in as root itself: root login is about to be turned off, so another account
    # with a key is needed.
    login_user=$(getent passwd | awk -F: '$3 >= 1000 && $3 < 65000 && $1 != "'"$OMNIVA_USER"'" && $1 != "nobody" { print $1 }' | while read -r candidate; do
      if has_key "$candidate"; then echo "$candidate"; break; fi
    done)
    if [ -z "$login_user" ]; then
      warn "no administrator account with an SSH key was found, so passwords and root login stay on"
      PENDING+=("Create an administrator account with your public key in ~/.ssh/authorized_keys (Oracle's Ubuntu image has 'ubuntu'), sign in as it, and run this script again with sudo: SSH hardening was skipped.")
      return 0
    fi
  elif ! has_key "$login_user"; then
    warn "$login_user has no public key in ~/.ssh/authorized_keys, so passwords stay on"
    PENDING+=("Add your public key to $login_user's ~/.ssh/authorized_keys, then run this script again: SSH hardening was skipped, so passwords and root login are still allowed.")
    return 0
  fi
  note "administrator account with a key: $login_user"

  local dropin=/etc/ssh/sshd_config.d/01-omniva-hardening.conf changed=false
  install -d -m 0755 /etc/ssh/sshd_config.d
  if write_file "$dropin" 0644 <<'EOF'; then
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
EOF
    changed=true
  fi
  if ! sshd -t; then
    rm -f "$dropin"
    echo "sshd rejected the configuration; the drop-in was removed" >&2
    exit 1
  fi
  if [ "$changed" = true ]; then
    systemctl reload ssh
    note "reloaded sshd"
  fi
  local effective
  effective=$(sshd -T 2>/dev/null | awk '/^passwordauthentication / { print $2 }')
  if [ "$effective" != no ]; then
    warn "sshd still reports passwordauthentication=$effective: another file wins over $dropin"
    PENDING+=("Find the file that keeps SSH passwords on (sshd -T, then grep -r PasswordAuthentication /etc/ssh).")
  else
    note "passwordauthentication: no, permitrootlogin: $(sshd -T | awk '/^permitrootlogin / { print $2 }')"
  fi
}

setup_swap() {
  log "Swap ($SWAP_SIZE)"
  local active_swap
  active_swap=$(swapon --show --noheadings)
  if [ -n "$active_swap" ]; then
    note "swap is already on: $(awk '{ print $1 " " $3 }' <<<"$active_swap" | paste -sd, -)"
  else
    if [ ! -f "$SWAP_FILE" ]; then
      fallocate -l "$SWAP_SIZE" "$SWAP_FILE"
    fi
    chmod 600 "$SWAP_FILE"
    mkswap "$SWAP_FILE" >/dev/null
    swapon "$SWAP_FILE"
    note "created and switched on $SWAP_FILE"
  fi
  if ! grep -qs "^$SWAP_FILE " /etc/fstab && [ -f "$SWAP_FILE" ]; then
    echo "$SWAP_FILE none swap sw 0 0" >>/etc/fstab
  fi
  # Use swap only to avoid running out of memory, not to cache.
  if write_file /etc/sysctl.d/99-omniva.conf 0644 <<'EOF'; then
vm.swappiness = 10
EOF
    sysctl --system >/dev/null
  fi
}

print_summary() {
  log "Done"
  cat <<EOF

Set in Oracle's console, not here (Networking > the VCN > the subnet's security list, or the
network security group of the instance). Ingress rules, source 0.0.0.0/0, TCP:
    22 (SSH, or limit the source to your own address), 80 (HTTP) and 443 (HTTPS)
Egress: allow all. Nothing else, and no UDP: PostgreSQL, Valkey and ClamAV are never reachable
from outside.

EOF
  if [ "${#PENDING[@]}" -gt 0 ]; then
    echo "Still to do:"
    local item
    for item in "${PENDING[@]}"; do
      printf '  - %s\n' "$item"
    done
  else
    echo "Nothing is left for this script to ask of you."
  fi
  if [ -f /var/run/reboot-required ]; then
    echo
    echo "A reboot is needed to finish updates: sudo reboot (the stack starts again by itself)."
  fi
}

main() {
  check_system
  install_packages
  install_docker
  setup_journal
  create_user_and_directories
  install_deploy_files
  setup_capacity_check
  setup_backups
  setup_firewall
  setup_unattended_upgrades
  setup_fail2ban
  harden_ssh
  setup_swap
  print_summary
}

# Sourced rather than run (to test one step), nothing starts.
if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  main "$@"
fi
