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
example, mode 600.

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

### Cloudflare R2 (files)

- One bucket per environment, with EU jurisdiction.
- An API token limited to that bucket gives `FILE_STORAGE_ACCESS_KEY_ID` and
  `FILE_STORAGE_SECRET_ACCESS_KEY`.
- `FILE_STORAGE_ENDPOINT` is the bucket's EU-jurisdiction S3 endpoint.

### Mailgun EU (email in and out)

- A sending domain in the EU region. `SMTP_URL` points at `smtp.eu.mailgun.org`.
- An inbound route for `EMAIL_INTAKE_DOMAIN` that posts to `<API>/v1/email-intake`.
- Event webhooks that post to `<API>/v1/email-events`.
- The webhook signing key gives `EMAIL_EVENTS_SIGNING_KEY` and `EMAIL_INTAKE_SIGNING_KEY`.

### AWS KMS (encryption keys)

- One symmetric key in `eu-central-1` per environment. Its ARN or alias is `KMS_KEY_ID`.
- An IAM user that can only `kms:Encrypt`, `kms:Decrypt` and `kms:GenerateDataKey` with that
  key gives `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`.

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
    on the server (`check-capacity.sh`) sends the same kind of event to production's DSN.
- The `restore-drill` cron monitor appears with the drill's first check-in. Set it to alert on
  a missed or failed check-in.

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
| `restore-drill` | `main` only, no reviewer | `DRILL_DATABASE_URL`, `NEON_API_KEY`, `SENTRY_DSN` | `NEON_PROJECT_ID`, `NEON_DATABASE_NAME`, `NEON_ROLE_NAME` |

- `DEPLOY_HOST` is the server's address, `DEPLOY_SSH_KEY` the private deploy key, and
  `DEPLOY_KNOWN_HOSTS` the `ssh-keyscan` output for that address. The host key is checked on
  every deploy; nothing is trusted on first use.
- `SITE_URL` is the environment's public address with no trailing slash, for example
  `https://staging.example.org`. Deploys and the promote check ask `<SITE_URL>/v1/health`.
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
| `restore-drill.failed` | The monthly drill could not restore, or its checks failed | `restore-drill.yml`; also the cron monitor | The restore drill section |
| Backup failed or missing, backup size anomaly | See the backups section | V07: `backup.sh` and the restore-drill workflow, through Sentry | The backups section |
| Uptime | `/v1/health` does not answer `"status":"ok"` on production or staging | Uptime monitor, every 5 minutes, by email | `docker compose ps`, the API's and worker's logs; the health body says which part is down |

## The restore drill

On the 1st of every month, `restore-drill.yml`:

1. Restores production to an hour ago in a temporary Neon branch.
2. Checks the branch:
   - every migration production had then is there;
   - the user, workspace, member, record, link, reminder-delivery, file and activity tables
     hold at least the rows production still has from before that moment;
   - none of those tables holds a row from after it.
3. Deletes the branch.

The drill reads counts only. It reads with row-level security off, as a role that bypasses
it (Neon's owner role). A role it would filter fails the drill instead of passing on a partial
count. Run it by hand from Actions → **Restore drill** → *Run workflow*.

## Measuring

```sh
DATABASE_URL=<owner role's address> pnpm --filter @omniva/api build
DATABASE_URL=<owner role's address> pnpm --filter @omniva/api measure
```

This prints the M8 report and the page views per page. It reads through the
`omniva_measurement` role, which can read product events and page views and nothing else.
