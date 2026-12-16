# Running Omniva

How Omniva is deployed, watched and recovered (spec, Operations; ADR 0017). The repository is
public: every secret lives in the server's environment files (`/srv/omniva/<environment>/.env`, mode
600) or in GitHub's environment secrets, never in a file here.

## Environments

| Environment | Data | Database | Deploys |
| --- | --- | --- | --- |
| Local | Yours, made up | Docker (`docker compose up`) | — |
| Staging | Synthetic only, never real people's | PostgreSQL in Docker on the server, its own volume | Every merge to `main` once CI passes (`deploy-staging.yml`) |
| Production | Real users' | PostgreSQL in Docker on the server, its own volume | By hand: **Promote to production** (`promote-production.yml`) |

Every merge to `main` builds the web, API and worker images for arm64 and pushes them to GitHub
Container Registry, tagged with the commit SHA (`images.yml`). A deploy (`deploy.yml`) waits for
that commit's images, copies `deploy/` to `/srv/omniva` on the server over SSH, and runs
`deploy.sh <environment> <sha>` there. The script pulls the images, runs the migrations first,
restarts the services, then waits up to 5 minutes until `/v1/health` names that commit with the
database, Redis and the worker healthy. If it does not, the script starts the previous images
again and the deploy fails. Migrations are forward-only and expand–contract, so the previous
code still works against the new schema. Staging sends `X-Robots-Tag: noindex` on every page.

### Promoting to production

1. Check the commit on staging. It has to be the one staging runs now.
2. Actions → **Promote to production** → *Run workflow* with its full SHA.
3. The workflow checks the commit is on `main`, passed CI, and is the `release` that staging's
   `/v1/health` reports, then waits for the `production` environment's reviewer to approve.
   After that it deploys the images already built for that SHA.

A failed health check rolls back by itself, to the images production ran before. To roll back
by hand, deploy the earlier commit to staging (re-run its **Deploy to staging** run), then
promote it. Its code works against the newer schema, because migrations only expand until a
later release contracts them.

The deploy log is the run's log. On the server, `/srv/omniva/<environment>/current-tag` and
`previous-tag` hold the tags that run now and before.

## Set up a server from scratch

Builds the one server Omniva runs on (ADR 0023) from nothing, in about an hour, and is also how
you rebuild it if Oracle takes it back. Everything on the server comes from files in `deploy/`:
`server-setup.sh` makes the machine, `compose.edge.yml` and `compose.production.yml` run the
stack, and `Caddyfile` is its front door. Every secret lives only in `/srv/omniva/production/.env`,
`/srv/omniva/staging/.env` and `/srv/omniva/edge.env` (mode 600, owner `omniva`), never in Git.

**The wizard.** Steps 1 to 3 and the accounts in the table below are yours alone: run
`deploy/setup-wizard.sh` on your own computer. It opens each page, says what to click and where
each credential goes, and never asks for one itself.

| # | Step | Time |
| --- | --- | --- |
| 1 | The Oracle VM: account, Frankfurt, ARM shape, security list | 15 min |
| 2 | DuckDNS: two subdomains pointing at the VM | 5 min |
| 3 | Run `server-setup.sh` | 10 min |
| 4 | Fill in the three env files | 8 min |
| 5 | Start the edge (Caddy) | 2 min |
| 6 | Start staging, then production | 10 min |
| 7 | The first health check | 5 min |

That is about 55 minutes. Oracle's Frankfurt ARM capacity can make step 1 wait ("Out of host
capacity": try again later or in another availability domain), and DuckDNS can take a few minutes
to answer; neither is counted.

### 1. The Oracle VM (15 min)

Wizard stages 2 to 5. In short: Ubuntu 24.04 (aarch64), shape `VM.Standard.A1.Flex` with 4 OCPUs
and 24 GB, a public IPv4 address, your admin SSH public key. In the subnet's security list, add
ingress rules for TCP 22, 80 and 443 from `0.0.0.0/0` and nothing else (no UDP, no 5432, no
6379). Optional: upgrade to pay-as-you-go so Oracle cannot reclaim an idle server (the free
resources stay free), with a $1 budget alert.

### 2. DuckDNS (5 min)

Wizard stage 6: two subdomains, one for production and one for staging, both set to the VM's
public IP. Check: `dig +short your-omniva.duckdns.org` prints the IP.

### 3. Run `server-setup.sh` (10 min)

Sign in as Oracle's default user, then fetch the repository and run the script:

```
ssh -i ~/.ssh/omniva_admin ubuntu@<the VM's IP>
sudo apt-get update && sudo apt-get install -y git
git clone https://github.com/Mohaned178/Omniva.git && cd Omniva/deploy
sudo DEPLOY_PUBLIC_KEY="$(cat)" ./server-setup.sh     # paste the deploy key's .pub line, then Ctrl-D
```

It is safe to run again, and prints what is left for you at the end. It installs Docker, opens the
firewall (22, 80, 443), turns on unattended security upgrades, fail2ban for SSH, SSH by key only
with root login off, a 4 GB swap file, the `omniva` user and `/srv/omniva`, and the Docker network
`omniva-edge`. It copies the deploy files into `/srv/omniva` and starts each env file from its
example, mode 600. It installs `age`, makes the restore drill's own key, and installs the nightly
backup timer, which stays off until `/srv/omniva/backup/backup.env` is filled in (step 4).

- **Do not close your first SSH session yet.** Open a second one (`ssh -i ... ubuntu@<IP>`) and
  check you can still sign in, before you close the first. The script will not turn passwords off
  unless your account has a key, but check anyway.
- The deploy key is the one GitHub Actions uses (`DEPLOY_SSH_KEY`). The `omniva` user is in the
  `docker` group, which on this server is the same as root: guard that key like a root key.
- Automatic reboots are off, so the server never goes down at a time you did not choose. Look for
  `/var/run/reboot-required` once a month (`ls /var/run/reboot-required`) and `sudo reboot` when it
  exists. Everything starts again by itself.
- Oracle's Ubuntu images may start with iptables rules that reject everything but SSH. The script
  puts accept rules for 80 and 443 in front of them. If the site is unreachable but the security
  list is right, look at `sudo iptables -S INPUT`.

### 4. Fill in the env files (8 min)

`/srv/omniva/production/.env`, `/srv/omniva/staging/.env` and `/srv/omniva/edge.env` start as copies
of `deploy/.env.production.example` and `deploy/edge.env.example`; each setting there says how to
make its value. Edit them as the `omniva` user (`sudo -iu omniva`, then `nano /srv/omniva/production/.env`).

```
openssl rand -hex 32        # POSTGRES_PASSWORD
openssl rand -base64 48     # AUTH_SECRET
openssl rand -base64 32     # LOCAL_MASTER_KEY
```

- Put `LOCAL_MASTER_KEY` in your password manager the moment you make it. Without it every stored
  file and sensitive field is unreadable, and no backup helps.
- **The backup settings** are a fourth file, `/srv/omniva/backup/backup.env` (made by
  `server-setup.sh`; see "Backups" below). Fill in the R2 bucket, token and endpoint, and **your age
  public key** (made on your own computer with `age-keygen`; the private half goes in your password
  manager and never on the server). Then run `sudo ./server-setup.sh` again: it switches the nightly
  backup on. Production only; staging is not backed up.
- Staging gets its own values for every secret. Never copy production's.
- Check nothing is left to fill in: `grep -l 'replace-with\|example.com\|your-omniva' /srv/omniva/*/.env /srv/omniva/edge.env` prints nothing.
- Check the modes: `stat -c '%a %U %n' /srv/omniva/*/.env /srv/omniva/edge.env` shows `600 omniva` for each.

### 5. Start the edge (2 min)

```
sudo -iu omniva
cd /srv/omniva
docker compose -p omniva-edge --env-file edge.env -f compose.edge.yml up -d
```

Caddy asks Let's Encrypt for a certificate for each host the first time it is asked for it, so
both DuckDNS names must already point at the server and ports 80 and 443 must be open. The
certificates live in the `caddy-data` volume: never delete it, or Let's Encrypt's rate limits will
lock you out of new ones for a week.

### 6. Start staging, then production (10 min)

The first deploy normally comes from GitHub Actions ("Deploy to staging", then "Promote to
production"), which runs `deploy/deploy.sh`. To start one by hand, as the `omniva` user in
`/srv/omniva`, with `<sha>` the full commit SHA of images already pushed to GitHub's registry:

```
export OMNIVA_IMAGE_TAG=<sha>
docker compose -p omniva-staging --env-file staging/.env -f compose.production.yml pull
docker compose -p omniva-staging --env-file staging/.env -f compose.production.yml run --rm migrate
docker compose -p omniva-staging --env-file staging/.env -f compose.production.yml up -d --wait
```

Then the same with `-p omniva-production` and `production/.env`. Every `docker compose` command
for the app stack needs `OMNIVA_IMAGE_TAG` exported (it names the images), also `ps`, `logs` and
`down`; plain `docker ps`, `docker logs <container>` and `docker exec` do not. ClamAV downloads its signatures
on first start, which takes a few minutes. Reminders do not wait for it; uploads do, and are held
until it answers.

**Staging** is a second compose project on the same server: its own subdomain, its own database
volume, its own secrets. It holds **synthetic data only**, never a real person's; Caddy sends
`X-Robots-Tag: noindex` on every page of it.

### 7. The first health check (5 min)

```
curl -s https://your-omniva.duckdns.org/v1/health
```

Expect `"status":"ok"`, the commit you deployed as `release`, and `api`, `database`, `redis` and
`worker` all `up`. Then:

- Open the site in a browser, sign up (the verification email goes through Brevo; check spam),
  and sign in.
- **Check the client address.** Sign in from your phone off Wi-Fi, then run
  `docker logs omniva-edge-caddy-1 2>&1 | tail -5`: the access log's `client_ip` must be the phone's
  address, not a Docker address such as `172.x.x.x` or the gateway. If every visitor shows the same
  Docker address, the per-address sign-up limits would count everyone as one person.
- `docker ps` lists only `omniva-edge-caddy-1` with published ports, and `ss -tlnp` on the server
  shows nothing but 22, 80 and 443 listening publicly.
- Memory: `docker stats --no-stream` should show the whole stack well under 24 GB; ClamAV is the
  biggest, about 1.1 to 2.5 GB for each environment.

### Database roles

PostgreSQL has one login role, `omniva`, the owner of the database. The migrations run as it
(the `migrate` service). The API and the worker log in as it too, but every connection they open
switches to `omniva_app` (`-c role=omniva_app`), a role that cannot log in, is not a superuser and
cannot bypass row-level security, so workspace isolation is enforced by PostgreSQL itself on every
query (ADR 0009). This is the same as local development and CI. To check it on the server:

```
docker exec -e PGOPTIONS=-crole=omniva_app omniva-production-postgres-1 \
  psql -U omniva -d omniva -c 'select current_user, (select rolbypassrls from pg_roles where rolname = current_user) as bypass, count(*) from record'
```

Expect `omniva_app`, `f`, and `0` (no workspace is set, so no row is visible).

### Logs and the server's memory

Every container, Caddy included (its access log has no query string and no Referer), writes
to the host's journal, which keeps 30 days and no more: `server-setup.sh` sets
`MaxRetentionSec=30day` and `SystemMaxUse=2G` in `/etc/systemd/journald.conf.d/omniva.conf`
(`OMNIVA_JOURNAL_MAX_USE` changes the size; at the size the oldest logs go first, so the cap
is a floor on how little 30 days can use, not a promise). Read them with
`docker logs <container>` or `journalctl CONTAINER_NAME=<container> --since '1 hour ago'`.
Logs hold IDs and technical detail, never user content; the Seam 1 test
`logs-and-error-reports.test.ts` fails if a marker word a user wrote reaches one. Memory limits: PostgreSQL 2 GB,
ClamAV 2.5 GB, API 1 GB, worker 768 MB, web 512 MB, Valkey 256 MB, per environment, and Caddy
256 MB: about 15 GB with both environments up, from 24 GB.

## Setting up the accounts

Everything here is done once, by a person, in each provider's dashboard. Accounts are in the EU
or Frankfurt region throughout. (ADR 0023 replaces Neon's history window with nightly backups
kept 14 days.)

### The server and the GitHub registry

- The server itself (Oracle VM, Docker, the `omniva` user, the files under `/srv/omniva`) is set
  up as the server section of this runbook describes.
- The images are published as `ghcr.io/mohaned178/omniva-web`, `-api` and `-worker` the first
  time `images.yml` runs. Make each of the three packages **public** (the repository's
  Packages → the package → Package settings → Change visibility), so the server pulls without a
  login. The code is public anyway; the images hold no secret.
- Deploy key: make a key pair for deploys only (`ssh-keygen -t ed25519 -f deploy_key -N ''`),
  add the public half to `~omniva/.ssh/authorized_keys` on the server, and keep the private half
  for the GitHub environments below. Get the host key lines with `ssh-keyscan -t ed25519 <host>`.

### Cloudflare R2 (encrypted backups)

R2 holds only the nightly backups, encrypted before they leave the server (ADR 0023). Files
live on the server's disk, not here.

- One bucket for production (staging holds synthetic data only and is not backed up): name
  `omniva-backups`, location **Europe** (EU jurisdiction).
- An API token limited to that one bucket, permission **Object Read & Write** (the nightly
  backup also deletes backups past the window, which that permission allows). It gives
  `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY` in `/srv/omniva/backup/backup.env`
  (below). The bucket's EU S3 endpoint is `BACKUP_S3_ENDPOINT`.
- **A lifecycle rule, as a second line behind the backup script's own pruning.** Bucket →
  Settings → Object lifecycle rules → Add rule: prefix `production/`, *Delete uploaded objects*
  after **14 days**. Backups past the window must not linger, because shredding a Workspace key
  only reaches backups once the last one holding it has gone (ADR 0013, its update of
  15 Dec 2026).
- The free tier is 10 GB. Look at the bucket's size now and then; an alert at 80% is V08's.

### Brevo (email out)

- A free account. **Senders & IP → Senders**: add and confirm an address you can read. It is
  `MAIL_FROM_ADDRESS`; Brevo refuses mail from any other sender.
- **SMTP & API → SMTP**: one SMTP key per environment (`omniva-production`, `omniva-staging`).
  Each gives that environment's `SMTP_URL`:
  `smtp://<login>:<key>@smtp-relay.brevo.com:587`, with `@` or `/` in either percent-encoded.
- The free plan sends 300 emails a day. `EMAIL_DAILY_QUOTA` (300) is what the 80% alert counts
  against, and the site-wide sign-up cap keeps verification emails inside it.
- Forwarding email into the Inbox stays off: leave `EMAIL_INTAKE_DOMAIN` and the two webhook
  signing keys unset until there is a real domain.

### Encryption keys

There is no key service account: the deployed environments use the local key service with
`LOCAL_MASTER_KEY`, kept only in the server's env file and your password manager (ADR 0013, its
update for ADR 0023). Moving to AWS KMS later means setting `KMS_KEY_ID` and the AWS credentials
instead, as ADR 0017 describes.

### Sentry EU (errors and alerts)

- An organization in Sentry's EU region (data stored in Germany). Its DSN is `SENTRY_DSN`; the
  API and worker refuse a DSN outside the EU, and production refuses to start without one.
- Keep the server-side data scrubbing on, and turn on *Prevent storing of IP addresses*.
  Omniva sends no request, user, cookie or breadcrumb data in any case.
- The web app reports browser errors to its own Browser JavaScript projects, whose DSNs are
  `WEB_SENTRY_DSN` in each environment's `.env` (leave it out and the web app reports
  nothing). The DSN is read from the running web container, so the one image serves both
  environments. Only the error's type, its stack and the page's path with ids replaced are
  sent: never the message, the query, cookies, a user or breadcrumbs. Caddy's
  `connect-src` allows `https://*.ingest.de.sentry.io` and nothing else.
- Alert rules:
  - *A new issue is created* → email the operators.
  - *An event's `context` tag is `OperationalAlert`* → email on every event. These are the
    alerts below. The API and worker raise them through their logs; the hourly capacity check
    on the server (`check-capacity.sh`) and the backup scripts (`backup.sh`, `restore-drill.sh`)
    send the same kind of event to production's DSN.
- The `backup` cron monitor appears with the first nightly backup's check-in (02:30 UTC every
  day). Set it to alert on a missed or failed check-in. **The free Developer plan includes one
  cron monitor** ([sentry.io/pricing](https://sentry.io/pricing/): "1 cron monitor"), so the
  nightly backup has it. The restore drill sends an error event instead, and the backup alerts
  if no drill has passed in 40 days. Do not add a second monitor: it is billed.

### Uptime monitor

A free uptime monitor (UptimeRobot's free plan; Better Stack's works the same) watches two
addresses and emails the operators when either fails. Make a *Keyword* monitor for each:

- `https://<production host>/v1/health` and `https://<staging host>/v1/health`, which answer
  `"status":"ok"` only while the database, Redis and the worker all are;
- keyword `"status":"ok"`, alert when it does **not** exist, interval 5 minutes, alert contact
  the operators' email.

Make them after the first deploy, or they alert on a site that is not up yet. `setup-wizard.sh`
walks through it.

### GitHub

| Environment | Protection | Secrets | Variables |
| --- | --- | --- | --- |
| `staging` | `main` only | `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` | `SITE_URL` |
| `production` | `main` only, a required reviewer | as staging | `SITE_URL` |
| `restore-drill` | `main` only, **no** reviewer | as staging | — |

- `DEPLOY_HOST` is the server's address, `DEPLOY_SSH_KEY` the private deploy key, and
  `DEPLOY_KNOWN_HOSTS` the `ssh-keyscan` output for that address. The host key is checked on
  every deploy; nothing is trusted on first use.
- `SITE_URL` is the environment's public address with no trailing slash, for example
  `https://staging.example.org`. Deploys and the promote check ask `<SITE_URL>/v1/health`.
- `restore-drill` has the same three secrets and no reviewer, so the monthly schedule runs
  unattended (`production` has a reviewer, and a scheduled run would wait for ever). It only
  starts `restore-drill.sh` on the server over SSH: no backup, key or user data reaches GitHub.
- Staging and production may be the same server with different keys, or two servers.

### Switching deploys on (go-live)

The **Deploy to staging** workflow stays disabled until the server and the secrets above exist,
because it would fail on every merge. When both do:

1. Make the three image packages public (see above) after the first `images.yml` run on `main`.
2. Fill in the `staging` and `production` environments' secrets and variables.
3. Actions → **Deploy to staging** → *Enable workflow*. Then merge, or re-run the latest
   **CI** run on `main`, and watch the deploy.
4. Once staging runs a commit, promote it with **Promote to production**.

## Alerts

Every alert reaches Sentry (or, for the uptime monitor, email) and holds IDs and counts only,
never anyone's content. Each of the Sentry ones is an error event tagged `context:
OperationalAlert`, so the one alert rule above emails them all.

| Alert | Raised when | Where | What to do |
| --- | --- | --- | --- |
| `reminders.late` | A reminder is not in the app 5 minutes after it was due, or an urgent reminder's email has not gone out 5 minutes on, outside quiet hours | Worker, every minute | Check `/v1/health` (is the worker up?), the worker's logs and the mail provider's status; the reminder is sent on the next check once the cause is gone |
| `reminders.schedule-repaired` | Reconciliation found a difference and repaired the reminder schedule | Worker, reconciliation | Nothing is lost: it was repaired. Find why it differed (a failed job, a deploy mid-change) in the logs around the time |
| `email.delivery-failures-spiking` | 10 or more emails failed within an hour | Worker, every 5 minutes | Look at Brevo's dashboard (blocked sender, a suspended account, the quota) and the sending domain's DNS |
| `email.daily-quota-near` | 80% of `EMAIL_DAILY_QUOTA` (default 300, Brevo's free plan) is sent today (UTC day); once a day | Worker, every 15 minutes | Look for a flood of sign-ups (`SITE_SIGN_UPS_PER_DAY` caps them); lower that cap, or move to a paid plan and raise `EMAIL_DAILY_QUOTA` |
| `capacity.disk-near` | Disk use is 80% or more on `/` or on Docker's data root | `check-capacity.sh`, hourly (systemd timer `omniva-capacity.timer`) | `docker system df`, `docker image prune -a`, `journalctl --disk-usage`; grow the boot volume if it keeps filling |
| `capacity.r2-near` | The R2 buckets together hold 80% of the free 10 GB | `check-capacity.sh`, hourly | Delete old backups, or move to R2's paid storage, a few cents a GB |
| `restore-drill.failed` | The monthly drill could not restore, or its checks failed | `restore-drill.sh` on the server, started by `restore-drill.yml`; the run also fails | The restore drill section |
| `restore-drill.overdue` | No drill has passed in 40 days (the schedule may be off: GitHub stops scheduled workflows after 60 days without activity in the repository) | `backup.sh`, every night | Run the drill by hand from Actions; re-enable the workflow if GitHub switched it off |
| `backup.failed` | A step of the nightly backup failed (the event names the step) | `backup.sh`; also the cron monitor's failed check-in | The backups section |
| `backup.size-anomaly` | A backup is under 50% or over 300% of the last one's size | `backup.sh` | Compare the manifest's row counts with the last one; a sudden drop can mean lost data |
| `backup.prune-failed` | Backups past 14 days could not be deleted | `backup.sh` | Check the R2 token and the lifecycle rule: the 14-day promise depends on it |
| Missed backup | No check-in within 2 hours of 02:30 UTC | Sentry cron monitor `backup` | `systemctl status omniva-backup.timer`, `journalctl -u omniva-backup.service` |
| Uptime | `/v1/health` does not answer `"status":"ok"` on production or staging | Uptime monitor, every 5 minutes, by email | `docker compose ps`, the API's and worker's logs; the health body says which part is down |

## Backups

Every night at 02:30 UTC `backup.sh` (started by the systemd timer `omniva-backup.timer`, as the
`omniva` user) backs up **production**. Staging holds synthetic data only and is not backed up.

1. It takes one consistent snapshot of the database. The row count of every table and the list
   of applied migrations are read inside that snapshot, so the manifest matches the dump.
2. It dumps the database (`pg_dump -Fc`) and the roles (without passwords), and archives the files
   volume. Each is encrypted with `age` as it streams, to **two** keys, and no plaintext touches
   the disk. Files are already encrypted per workspace; this is a second layer.
3. It writes the manifest (time, release, size and sha256 of each file, migrations, row counts,
   the number of entries in the files archive), encrypted the same way.
4. It uploads to the R2 bucket under `production/<UTC time>/`, the manifest **last**, so a folder
   with a manifest is a whole backup.
5. It deletes backups older than **14 days**, which is the backup window (ADR 0013, its update of
   15 Dec 2026): a shredded Workspace key is gone from every backup within 14 days.

The two keys:

| Key | Private half | Used for |
| --- | --- | --- |
| Yours (`BACKUP_AGE_OWNER_RECIPIENT`) | In your password manager only, **offline**, never on the server | A real restore, when the server is gone |
| The drill's (`BACKUP_AGE_DRILL_RECIPIENT`) | `/srv/omniva/backup/drill.key`, mode 600, owner `omniva`, made by `server-setup.sh` | The monthly restore drill on the server |

**What this protects against.** The drill key sits on the server, so anyone who gets into the
server can read the backups. They could already read the live data and the master key, so this
costs nothing more. What the encryption protects is the bucket: a leaked R2 token, a mistake in
the bucket's settings or a breach at Cloudflare shows only encrypted files. It is encryption at
rest for the backups, not a promise that Omniva cannot read your data: Omniva holds the keys.

**The files on the server** (`/srv/omniva/backup/`, mode 700):

- `backup.env`: the R2 bucket, the token, and the two public keys (made from `backup.env.example`
  by `server-setup.sh`; you fill in the R2 values and your public key, then run
  `sudo ./server-setup.sh` again, which switches the timer on).
- `drill.key`: the drill's private key.
- `state/`: the sizes of the last backup, when the backups began and when the drill last passed.

**Watching it.** Sentry gets a check-in on every run (the cron monitor `backup`), so a night that
does not run, or fails, alerts. It also gets an error event when a step fails
(`backup.failed`, naming the step), when a backup is under 50% or over 300% of the last one's size
(`backup.size-anomaly`, the thresholds are `MIN_PERCENT_OF_LAST` and `MAX_PERCENT_OF_LAST` in
`backup.sh`; sizes under 1 MB are not compared), and when old backups could not be deleted
(`backup.prune-failed`). The events hold step names and sizes, never content. On the server:

```
systemctl list-timers omniva-backup.timer          # when it runs next, and last ran
journalctl -u omniva-backup.service -n 50          # what the last run said
sudo -iu omniva /srv/omniva/backup.sh              # run one now
```

## The restore drill

On the 1st of every month, `restore-drill.yml` connects to the server over SSH (with the deploy
secrets of the `restore-drill` environment) and starts `/srv/omniva/restore-drill.sh`. Everything
else happens **on the server**, with the drill's own key. GitHub learns only whether the script
passed. No backup, key or user data ever reaches it. The script:

1. Finds the newest backup that has a manifest, downloads it, decrypts the manifest with the drill
   key, and checks the size and sha256 of every downloaded file against it.
2. Starts a throwaway PostgreSQL 17 container on a network of its own, with no published port and
   its data in memory. It restores the roles, then the database (`pg_restore --exit-on-error`).
3. Checks that the files archive decrypts and holds the number of entries the manifest says.
4. Runs the API image's `run-restore-drill` against the restored database:
   - **migrations**: exactly the ones the manifest lists;
   - **isolation**: every table with a `workspace_id` (and `workspace`) has row-level security
     enabled, forced and at least one policy;
   - **row counts**: every table holds exactly as many rows as the manifest counted in the
     backup's own snapshot, and no table is missing from the manifest.
5. Removes the container, the network and the downloads, whatever happened.

It reads counts and names only. It never connects to production's database. A pass writes the
time to `/srv/omniva/backup/state/last-drill-ok`; a failure raises `restore-drill.failed` in
Sentry (an error event naming the step) and fails the run, which GitHub emails you about.

Run it by hand: Actions → **Restore drill** → *Run workflow*, or on the server
`sudo -iu omniva /srv/omniva/restore-drill.sh`. Do it once after the first nightly backup, and
after any change to the backup or the database's roles.

If it fails, the output says the step. A sha256 or size mismatch means the object in the bucket
is damaged: run a backup now and the drill again. A row count that differs means the backup does
not match what it was taken from: treat the backups as untrusted until you find out why.

GitHub switches scheduled workflows off after 60 days without any activity in the repository.
Sentry cannot see a drill that never starts, so the nightly backup raises
`restore-drill.overdue` after 40 days without a pass. If it does, open the Actions tab and
re-enable the workflow.

## Restore production from a backup

For a lost server, or damaged data. You need, from your password manager: **your age private key**
(the offline half of `BACKUP_AGE_OWNER_RECIPIENT`), the R2 token (or open the bucket in
Cloudflare's dashboard), and the `LOCAL_MASTER_KEY` that was in use when the backup was taken.
Nothing on the old server is needed.

1. **Choose where.** A new server: do "Set up a server from scratch" steps 1 to 4, putting the
   same `LOCAL_MASTER_KEY` in `production/.env` (a backup's wrapped Workspace keys open only with
   the master key of the time; after a rotation, the old one, see below). A new `POSTGRES_PASSWORD`
   and `AUTH_SECRET` are fine: everyone is signed in again. The same server: stop the app
   (`docker compose -p omniva-production ... stop api worker web`) and keep the damaged database
   (step 5) until the restore is checked.
2. **Download the newest folder** of `production/` from the bucket (Cloudflare dashboard → the
   bucket → Objects, or `rclone`): `database.dump.age`, `roles.sql.age`, `files.tar.age` and
   `manifest.json.age`. A folder without a `manifest.json.age` was cut short: take the one before.
3. **Decrypt** on a computer you trust, with your key in a file you delete afterwards:

   ```
   for f in manifest.json roles.sql database.dump files.tar; do age -d -i omniva-backup.key "$f.age" > "$f"; done
   sha256sum *.age        # each must equal the sha256 the manifest lists for it
   ```

4. **Start only the database** on the server (compose needs `OMNIVA_IMAGE_TAG` exported, any tag):

   ```
   docker compose -p omniva-production --env-file production/.env -f compose.production.yml up -d postgres
   ```

5. **On the same server only**, set the damaged database aside: `docker exec omniva-production-postgres-1 psql -U omniva -d postgres -c 'ALTER DATABASE omniva RENAME TO omniva_damaged' -c 'CREATE DATABASE omniva'`.
6. **Restore** the roles, the database and the files (copy the decrypted files to the server first):

   ```
   docker exec -i omniva-production-postgres-1 psql -U omniva -d postgres < roles.sql      # "role omniva already exists" is expected
   docker exec -i omniva-production-postgres-1 pg_restore -U omniva -d omniva --exit-on-error < database.dump
   docker run --rm -i --user 0 --entrypoint tar -v omniva-production_files:/data ghcr.io/mohaned178/omniva-api:<sha> -xf - -C /data < files.tar
   ```

7. **Check it against the manifest**: the counts in `manifest.json` under `rows` against
   `docker exec omniva-production-postgres-1 psql -U omniva -d omniva -c 'select count(*) from "user"'`
   (and `record`, `workspace`), and `ls | wc -l` of the files volume against `files.entries`.
8. **Bring the app up**: run the deploy for the release the manifest names (or any newer one),
   which applies the migrations and starts the services: `deploy.sh production <sha>`.
   Check `https://<site>/v1/health`, sign in, open a Record and a file.
9. **A new server** has a new address: point the DuckDNS name at it, and Caddy gets a certificate
   when the name answers.
10. Take a backup at once (`/srv/omniva/backup.sh`) and run the restore drill.

Reminders: the worker sends what came due while Omniva was down once it is back (ADR 0012).

## What is lost

**Up to one day.** Everything written since the last nightly backup (02:30 UTC) is lost on a
restore: Records, files, sign-ups and changes made in those hours. Anyone who signed up in that
window has to sign up again. What the last backup holds is restored exactly (the drill proves it every month); older
backups reach back 14 days, and no further.

Not lost, because it lives elsewhere: the code and images (GitHub), the keys (your password
manager), and the backups themselves (R2).

## Rotate the master key

The master key (`LOCAL_MASTER_KEY`, ADR 0013) wraps every Workspace key. Rotate it if it may have
been seen, or once a year. KMS is not used, so there is nothing to rotate there. About 10 minutes,
with a short outage of the API and the worker.

1. Make a new key: `openssl rand -base64 32`. Put it in your password manager now, as a new item.
   **Keep the old key too**, labelled with today's date: see step 7.
2. Take a backup (`sudo -iu omniva /srv/omniva/backup.sh`), so the state before the change is
   safe in the bucket.
3. Stop the API and the worker: `docker compose -p omniva-production --env-file production/.env -f compose.production.yml stop api worker`
   (with `OMNIVA_IMAGE_TAG` exported).
4. Put the NEW key in `LOCAL_MASTER_KEY` in `/srv/omniva/production/.env`.
5. Rewrap the Workspace keys. The old key is read from your shell, not typed into a file:

   ```
   read -rsp 'Old master key: ' OLD_LOCAL_MASTER_KEY; export OLD_LOCAL_MASTER_KEY
   docker compose -p omniva-production --env-file production/.env -f compose.production.yml \
     run --rm --no-deps -e OLD_LOCAL_MASTER_KEY api node dist/platform/encryption/run-rotate-master-key.js
   unset OLD_LOCAL_MASTER_KEY
   ```

   It prints `rewrapped N, already rotated 0, shredded S, failed 0`, never a key. It is safe to
   run again after an interruption: keys the new key already opens are left alone. If `failed` is
   not 0, it names the workspaces and exits non-zero: put the old key back in `.env`, start the
   services (step 6) and look into it before trying again.
6. Start the services: `docker compose ... up -d api worker`. Check `/v1/health`, sign in, open a
   Record with a Sensitive field and a file.
7. Take another backup. **Keep the old master key in your password manager for 14 days**, then
   delete it. Backups made before today hold Workspace keys wrapped with the old one, and a
   restore from one needs it (put it in `LOCAL_MASTER_KEY` for that restore). They are all gone
   after 14 days.

Staging has its own master key: rotate it the same way, in its own `.env`, with `-p omniva-staging`.
Rotating a key that leaked does not take back what was already read with it.

## Rotate the backup and drill keys

**Your key (offline).** Rotate it if the private key may have been seen, or if you lose
confidence in where it is kept.

1. On your own computer: `age-keygen -o omniva-backup-<year>.key`. It prints `Public key: age1...`.
   Put the whole file in your password manager as a new item, then delete the file.
2. On the server, in `/srv/omniva/backup/backup.env`, set `BACKUP_AGE_OWNER_RECIPIENT` to the new
   public key.
3. Run a backup now: `sudo -iu omniva /srv/omniva/backup.sh`. From this one on, backups open with
   the new key only.
4. **Backups already in the bucket stay readable with the OLD private key until they expire in
   14 days.** Keep the old private key until then, then destroy it (delete it from the password
   manager). If the old key leaked, anyone holding it can read those backups until then; to cut
   that short, delete the older folders in the bucket once the new backup is there.

**The drill's key (on the server).** Rotate it at the same time, or alone.

1. As `omniva`: `cd /srv/omniva/backup && mv drill.key drill.key.old && age-keygen -o drill.key`.
2. Put its public half into `backup.env`: `age-keygen -y drill.key` prints it (or run
   `sudo ./server-setup.sh`, which writes it in).
3. Run a backup (`/srv/omniva/backup.sh`), then the restore drill (Actions → **Restore drill**).
   When it passes, `shred -u drill.key.old`: the drill reads only the newest backup, and your key
   is the one for restoring older ones.

## Measuring

```sh
DATABASE_URL=<owner role's address> pnpm --filter @omniva/api build
DATABASE_URL=<owner role's address> pnpm --filter @omniva/api measure
```

This prints the M8 report and the page views per page. It reads through the
`omniva_measurement` role, which can read product events and page views and nothing else.
