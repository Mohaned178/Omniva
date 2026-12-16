# M8 Free public launch

[GitHub milestone 8](https://github.com/Mohaned178/Omniva/milestone/8) · branch `milestone/m8-free-public-launch` · starts after M7 is merged (its plan lands with M7's PR). Wave 1 (V01–V03) touches no app code.

M8 puts Omniva on the internet so that anybody can sign up and use it, at **$0 a month**. It also makes the repository something a newcomer can understand and run. This is a real launch: real people will keep real documents in it. So the trust bar of the spec (privacy, isolation, backups, zero missed reminders) is kept, even though the hosting is free.

## Owner's decisions (14 Dec 2026)

- **Cost:** everything must be free.
- **Hosting:** one **Oracle Cloud Always Free** ARM server (4 cores, 24 GB, free with no time limit). It runs the whole Docker stack:
  - Caddy for HTTPS;
  - the web app, the API and the worker;
  - PostgreSQL, Valkey and ClamAV.
- **Why not managed free tiers:**
  - Render has no free worker, and its free web services sleep after 15 minutes.
  - Neon's free plan has 100 compute-hours a month per project. The worker polls the database (ADR 0015), so the database never idles and those hours would run out.
- **Purpose:** the app is open to **anybody, with real data**. It is not a demo.
- **Address:** a free subdomain such as `omniva.duckdns.org`, with HTTPS from Let's Encrypt.
  - Email goes out through **Brevo's free plan** (300 a day), from a verified single sender. Messages may land in spam until a real domain is bought (about $10 a year).
  - Forwarding email into the Inbox stays off until then.
- **License:** **AGPL-3.0**.

## Hosting change (16 Dec 2026)

The owner could not use the Oracle account, and chose free managed services instead, so nothing runs on their own computer:

- **Web app:** Vercel (Hobby), <https://omniva-seven.vercel.app>. It forwards `/v1` to the API (`OMNIVA_API_PROXY_URL`), so the browser sees one origin.
- **API and worker:** one free Render web service, `omniva-api` in Frankfurt (`render.yaml`, `apps/api/render-start.sh`): migrations, then the worker beside the API. Redis is Render's free Key Value.
- **Database:** Supabase free, in the EU (eu-west-1), through the session pooler.
- **Email:** Brevo over SMTP port 2525, because Render's free plan blocks 25, 465 and 587.

What the owner accepted with it:
- uploads are held (no ClamAV);
- files on Render's disk are lost on restart;
- the API sleeps after 15 idle minutes, and an uptime monitor keeps it awake;
- no backups and no staging yet;
- a throwaway Neon database for any restore drill.

The set-up steps are in `docs/operations/free-managed-hosting.md` (PRs #133, #134). ADR 0023, the wizard and the runbook still describe the Oracle server, and get updated in a follow-up.

## Risks the owner accepts with free hosting

| Risk | Mitigation in M8 |
|---|---|
| One server: if it fails, Omniva is down, and no reminders go out until it is back | Hourly health check and uptime alerts (V08). The worker sends what is due once it is back, as ADR 0012 already provides. Restore steps are written in the runbook and practised monthly (V07). |
| Oracle may reclaim an Always Free server it considers idle, and Frankfurt ARM capacity can be scarce | Check the CPU and memory use in Oracle's console; keep a backup of the server set-up so it can be rebuilt in under an hour (V05). Upgrading to pay-as-you-go keeps the free resources free and stops the reclaiming. This is the owner's choice at set-up, with a $1 budget alert. |
| Verification and reminder emails can land in spam on a free subdomain | A "check your spam folder" note on sign-up and in Settings. A real domain later is a one-setting change (V04). |
| No paid key service (AWS KMS costs $1 a month a key) | The master key lives only in the server's secret file and in the owner's password manager, never in Git or backups. It is rotated by the runbook (V01, V05). |
| Free-plan limits on email and storage | Brevo's 300 emails a day and Cloudflare R2's free 10 GB are watched by V08 alerts at 80%. |

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | V01, V02, V03 | decisions and repo work: no accounts or app changes needed |
| 2 | V04, V05, V06 | the code and config for the new hosting; V04's settings feed V05 |
| 3 | V07, V08, V09 | backups, monitoring and data rights need the stack from wave 2 |
| 4 | V10 | the owner creates the accounts and goes live, with the guide from V05 |

## Progress

- Wave 1: V01 and V03 merged 15 Dec 2026; V02 merged (live link added at V10). Wave 2: V05 and V06 merged (V05 proven locally on amd64; arm64, the real VM and the first real deploy come at V10). V04 merged. Wave 3: V09 merged (the owner approved the V04 and V09 screens on 16 Dec; they had no Figma frames); V08 and V07 merged 16 Dec. Review fixes, CodeQL fix and the verification-email batch (CI) followed; PR #121 is ready. Stale branches, old worktrees and #73 cleaned up. V10 started 16 Dec on free managed hosting instead of Oracle (see "Hosting change"): live on Vercel + Render + Supabase at 23:36, health ok. Sign-up failed through Supabase's pooler (the role switch was dropped, and the row-level security check refused, as designed); the fix is PR #135.

## Items

### V01 Record the free-hosting decision
Effort medium · ADRs 0013, 0017 · run `/domain-modeling`

- [x] ADR 0023 "Free public hosting on one Oracle VM" supersedes ADR 0017 for now. It covers:
  - the chosen providers: Oracle Frankfurt, Cloudflare R2 EU for backups, Brevo and Sentry EU;
  - the risks table above;
  - what moves Omniva back to ADR 0017's paid set-up: users, load, or money.
- [x] ADR 0013 notes that a deployed environment may use the local key service with a master key kept as a server secret, and states what that gives up compared with KMS.
- [x] The spec's Operations section matches: environments, the restore window, alerts and the $0 cost.
- [x] The open backup question is settled with the owner at the start of M8. Crypto-shredding does not reach backups at once (see "ADR 0013 backup gap"). Either the backups expire within N days and the ADR says so, or wrapped keys stay out of the backups.

### V02 A README that explains Omniva
Effort medium · no app code

- [x] The top of the README says what Omniva is, for whom, and why it is different: connected records, reminders you can trust, privacy. It shows three screenshots (Overview, a record, Recurring) and links to the live site.
- [x] A features list by area, in the app's own words (GLOSSARY.md).
- [x] Quick start in five commands, from clone to sign-in in Mailpit, tested on a clean clone.
- [x] Architecture in one diagram: web, API, worker, PostgreSQL, Valkey, file storage, ClamAV. It links to the ADRs and the system design.
- [x] How it is tested (the three seams), a CI badge, and links to the contributing guide, the security policy and the license.

### V03 A project others can contribute to
Effort low · no app code

- [x] `LICENSE` is AGPL-3.0. The `license` field is set in each `package.json`.
- [x] `CONTRIBUTING.md`: set-up, branches, the test seams, the coding standards, and that a PR needs green CI.
- [x] `SECURITY.md`: how to report a vulnerability privately (GitHub private advisories), and what is in scope.
- [x] Issue templates (bug, idea) and a PR template with the README's shared boxes.
- [x] Dependabot for npm, GitHub Actions and Docker images, weekly and grouped. CodeQL code scanning and secret scanning are on (free for public repositories).
- [ ] Repository description, topics and website link are set. (Description and topics set 15 Dec; the website link waits for the live address in V10.)
- [x] Stale branches and the M1–M7 worktrees are removed (the owner approves the list first). Issue #73 is closed or updated. `F:\Omniva`'s own uncommitted work is left alone.

### V04 Settings for a free deployment
Effort high · ADR 0019 · API config: `apps/api/src/platform/config/app-config.ts`

- [x] File storage on the server's disk as well as S3: a disk-backed store behind the existing file-storage port. Cloudflare R2 holds only the encrypted backups.
- [x] Email through any SMTP service (Brevo here), with the From address and name as settings. The intake webhook is off when `EMAIL_INTAKE_DOMAIN` is unset, and Settings then hides forwarding.
- [x] "Check your spam folder" on the verification-sent page, beside "Send test notification", and in password reset.
- [x] A deployed environment refuses to start without these: a strong `AUTH_SECRET`, `LOCAL_MASTER_KEY` and `WEB_ORIGIN`, and `TRUSTED_PROXY_HOPS` set to 1 behind Caddy. Each setting is checked at start-up, with a clear error.
- [x] Seam 1 tests for the disk store, including isolation and the malware-scan flow, and for the start-up checks.

### V05 One Docker stack for the server
Effort high · spec Operations

- [x] `deploy/compose.production.yml` (web, API, worker, PostgreSQL 17, Valkey and ClamAV: one environment, run once as production and once as staging) and `deploy/compose.edge.yml` (Caddy, shared by both environments), with health checks, restart policies, memory limits, and named volumes for the database, the files and ClamAV's signatures.
- [x] Only Caddy is reachable from the internet, on ports 80 and 443. PostgreSQL, Valkey and ClamAV sit on an internal network.
- [x] A Caddyfile for automatic HTTPS, with security headers (HSTS, CSP, frame-ancestors none) and the API under `/v1`, so the web app and the API share one origin.
- [x] `deploy/server-setup.sh` turns a fresh Ubuntu ARM VM into a server, and can be run again safely. It sets up:
  - Docker;
  - the firewall (Oracle security list plus ufw);
  - unattended security upgrades;
  - fail2ban for SSH, and SSH by key only;
  - swap;
  - the `omniva` user.
- [x] Secrets live only in `/srv/omniva/production/.env`, `/srv/omniva/staging/.env` and `/srv/omniva/edge.env` (mode 600), never in Git. `deploy/.env.production.example` and `deploy/edge.env.example` list each one and say how to make it.
- [x] Staging runs on the same server as a second compose project, on its own subdomain and database, with synthetic data only.
- [x] The runbook gets a "set up a server from scratch" section, timed at under an hour. A `/wizard` script walks the owner through each account step only they can do.

### V06 Deploy from GitHub Actions
Effort medium · replaces `render.yaml` and the Render steps in `deploy.yml`

- [x] CI builds the arm64 images for the web app, the API and the worker on every merge. It pushes them to GitHub Container Registry, which is free for public repos, tagged with the commit SHA.
- [x] A merge to `main` deploys to staging. "Promote to production" deploys a chosen SHA that is already live on staging. Each deploy:
  - connects over SSH, with a deploy key held in GitHub environment secrets;
  - runs the migrations first, then restarts the services;
  - waits until `/health` reports the database, Redis and the worker as healthy.
- [x] A failed health check rolls back to the previous images. Migrations are expand–contract, so the old code still runs against the new schema.
- [ ] `render.yaml`, the Render deploy hooks and the Neon-only restore-drill steps are removed. "Deploy to staging" is re-enabled. (Render removed in V06; the Neon drill steps went in V07. The hosting change of 16 Dec brought `render.yaml` back, for the managed hosting.)

### V07 Backups and the restore drill
Effort high · spec Operations "Daily encrypted backups", ADR 0013

- [x] A nightly `pg_dump` and a copy of the files, encrypted with `age` to two public keys: the owner's, whose private key is held only by the owner, and a drill key held on the server. They are uploaded to Cloudflare R2's free tier (EU bucket), and kept 14 days (the window V01 settled). A backup larger or smaller than expected, or a missing one, raises an alert.
- [x] The monthly restore drill runs on the server, with its own key, started by GitHub Actions over SSH (no user data reaches GitHub):
  - restores the newest backup into a throwaway PostgreSQL;
  - runs the migrations check and the isolation policies check;
  - counts rows against the backup's manifest;
  - alerts on failure.
- [x] The runbook covers how to restore production, how to rotate the master key and the backup key, and what is lost between backups. Data written since the last nightly backup is lost.

### V08 Know when something is wrong
Effort medium · spec Operations "Alerts", "Logs never contain user content"

- [x] Sentry's free developer plan (EU region) for the API, the worker and the web app, with the content scrubbing the spec requires. A Seam 1 test shows that no record field reaches an event.
- [ ] A free uptime monitor (UptimeRobot or Better Stack) on `/health` for production and staging, alerting the owner by email. (Documented in the runbook and the wizard; the owner creates the monitors in V10.)
- [x] The spec's alerts go to Sentry or email:
  - a reminder more than 5 minutes late;
  - reconciliation differences;
  - delivery-failure spikes;
  - a failed backup or restore drill;
  - disk use, the Brevo quota and the R2 quota over 80%.
- [x] Logs rotate at 30 days on the server, with no user content (checked by the existing log tests).

### V09 What people need before they sign up
Effort high · issue #114, stories 137, 138, M142 · specs it touches: settings, public-site

- [x] #114 is built after V01's backup decision: the Download my data, Delete my account and Delete record screens, plus the calendar feed settings.
- [x] The privacy page names the real processors and where data lives: Oracle Frankfurt, Cloudflare R2 EU for encrypted backups, Brevo for email, Sentry EU for errors.
- [x] A short Terms page and a contact address for privacy and security requests. Both are linked in the footer.
- [x] The pricing page says Omniva is free. The promises it lists still hold.
- [x] Sign-up limits on top of the existing rate limits: per IP, per day, and a site-wide cap. The cap protects the 300-a-day email quota and stops bulk sign-ups, without a CAPTCHA (the spec has no third-party trackers).

### V10 Go live (the owner, guided)
Effort low · owner review I

The owner creates every account and holds every password and key. The agent prepares, checks and documents, and never enters credentials.

The Oracle steps below were replaced by the hosting change of 16 Dec 2026. The boxes follow the managed hosting.

- [x] The owner creates the Supabase (EU), Render and Vercel accounts. Render deploys `omniva-api` from the blueprint on `main`, Vercel deploys `apps/web`, and `WEB_ORIGIN` and `API_PUBLIC_URL` name the Vercel address.
- [x] `/v1/health` through Vercel reports the API, the database, Redis and the worker up (16 Dec, 23:36).
- [ ] The owner sets up Brevo (a verified sender, SMTP on port 2525) and saves `LOCAL_MASTER_KEY` from Render in their password manager.
- [ ] An UptimeRobot monitor checks `https://omniva-seven.vercel.app/v1/health` every 5 minutes.
- [ ] Supabase's Data API is off, so its public key cannot read Omniva's tables.
- [ ] The smoke test passes on the live site:
  - sign up, verify and sign in (failed on 16 Dec; fix in PR #135);
  - add a record with a reminder;
  - get a reminder email;
  - export;
  - delete the account.
- [x] The README's live link is in place.
- [ ] The owner approves the launch.
- Deferred on the free plans, until paid hosting or a server exists: uploads with a virus scan, backups and the restore drill, staging, and the isolation suite against staging.

## Milestone done

- [ ] Every item above is ticked, with the README's shared boxes. The Figma boxes apply only to V04's spam note and V09's screens.
- [ ] Production has served for 7 days with uptime alerts and no missed reminders, and the monthly cost reads $0.
- [x] `/code-review` shows no hard violations; `graphify update .` run
- [x] PR open with the owner's answers and the risks table
