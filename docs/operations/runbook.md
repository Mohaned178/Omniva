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
- Alert rules:
  - *A new issue is created* → email the operators.
  - *An event's `context` tag is `OperationalAlert`* → email on every event. These are the
    alerts below.
- The `restore-drill` cron monitor appears with the drill's first check-in. Set it to alert on
  a missed or failed check-in.

### Uptime monitor

A free uptime monitor watches two addresses every 5 minutes and emails the operators when
either fails:

- `<API>/v1/health`, which answers healthy only while the database, Redis and the worker all
  are;
- the web app's home page.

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

Every alert reaches Sentry and holds IDs and counts only, never anyone's content.

| Alert | Raised when | Where |
| --- | --- | --- |
| `reminders.late` | A reminder is not in the app 5 minutes after it was due, or an urgent reminder's email has not gone out 5 minutes on, outside quiet hours | Worker, every minute |
| `reminders.schedule-repaired` | Reconciliation found a difference and repaired the reminder schedule | Worker, reconciliation |
| `email.delivery-failures-spiking` | 10 or more emails failed within an hour | Worker, every 5 minutes |
| `restore-drill.failed` | The monthly drill could not restore, or its checks failed | `restore-drill.yml`; also the cron monitor |
| Uptime | `/v1/health` or the home page fails | Uptime monitor |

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
