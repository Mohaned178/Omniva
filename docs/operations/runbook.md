# Running Omniva

How Omniva is deployed, watched and recovered (spec, Operations; ADR 0017). The repository is
public: every secret lives in a managed secrets store (Render's environment variables, GitHub's
environment secrets), never in a file here.

## Environments

| Environment | Data | Database | Deploys |
| --- | --- | --- | --- |
| Local | Yours, made up | Docker (`docker compose up`) | — |
| Staging | Synthetic only, never real people's | Neon free tier, its own project | Every merge to `main` once CI passes (`deploy-staging.yml`) |
| Production | Real users' | Neon, Frankfurt, 14-day history | By hand: **Promote to production** (`promote-production.yml`) |

A deploy always runs the migrations first, then deploys that exact commit to the API, the worker
and the web app on Render, then waits until `/v1/health` answers healthy and names that commit (`deploy.yml`).
Migrations are forward-only and expand–contract, so the code still live during a deploy keeps
working. Staging sends `X-Robots-Tag: noindex` on every page.

### Promoting to production

1. Check the commit on staging.
2. Actions → **Promote to production** → *Run workflow* with its full SHA.
3. The workflow checks the commit is on `main` and passed CI, then waits for the `production`
   environment's reviewer to approve.

To roll back, promote the earlier commit. Its code works against the newer schema, because
migrations only expand until a later release contracts them.

## Setting up the accounts

Everything here is done once, by a person, in each provider's dashboard. Accounts are in the EU
or Frankfurt region throughout. ADR 0017 asks for the plans and costs to be confirmed at this
point; two need a decision:

- **Neon's history window.** Neon offers a 14-day history only on its Scale plan; its Launch
  plan stops at 7 days. Either take Scale for production, or change ADR 0017's 14 days.
- **The staging worker.** Render has no free plan for background workers. clamd needs about
  1 GB of memory for its signatures, so the worker needs a 2 GB plan on staging too. Either pay
  for it, or decide staging runs without a worker.

### Neon (PostgreSQL)

- Production project in AWS Frankfurt (`aws-eu-central-1`), history window set to 14 days.
- Staging project on the free plan.
- In each project:
  - Use the owner role for `DATABASE_URL` (pooled address) and `MIGRATION_DATABASE_URL`
    (direct address). The migrations create the `omniva_app` and `omniva_measurement` roles
    and grant them to it.
  - Make a Neon API key for the restore drill.

### Render (web, API, worker, Key Value)

- Apply `render.yaml` as a Blueprint, then enter every `sync: false` value in the dashboard.
- Copy each service's deploy hook into the matching GitHub environment's secrets.
- Keep the services' logs inside Render, which holds them for less than 30 days. Add no log
  stream to a third party.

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
| `staging` | `main` only | `MIGRATION_DATABASE_URL`, `RENDER_DEPLOY_HOOK_API`, `RENDER_DEPLOY_HOOK_WORKER`, `RENDER_DEPLOY_HOOK_WEB` | `API_PUBLIC_URL` |
| `production` | `main` only, a required reviewer | as staging | `API_PUBLIC_URL` |
| `restore-drill` | `main` only, no reviewer | `DRILL_DATABASE_URL`, `NEON_API_KEY`, `SENTRY_DSN` | `NEON_PROJECT_ID`, `NEON_DATABASE_NAME`, `NEON_ROLE_NAME` |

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
