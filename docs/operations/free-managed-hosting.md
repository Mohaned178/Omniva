# Free managed hosting: Vercel + Render + Supabase

The owner's decision of 16 Dec 2026, replacing the Oracle server of ADR 0023 for the launch:
Omniva runs on free managed services, so nothing runs on anyone's own computer.

| Part | Where | Free plan |
| --- | --- | --- |
| Web app | Vercel (`apps/web`, region `fra1`) | Hobby |
| API and worker, in one service | Render web service `omniva-api` (Frankfurt) | Free, 512 MB, sleeps after 15 idle minutes |
| Redis | Render Key Value `omniva-keyvalue` | Free, 25 MB, not persistent |
| PostgreSQL | Supabase project (Frankfurt) | Free, 500 MB |
| Email | Brevo SMTP on port 2525 | Free, 300 a day |

The browser only ever talks to the Vercel address. The web server forwards `/v1/*` to Render
(`OMNIVA_API_PROXY_URL`, `apps/web/next.config.ts`), so the session cookie and the API's origin
checks see one origin.

## What the free plans give up, for now

- **No virus scanner.** ClamAV needs more memory than any free plan has, so uploads are held and
  never released (`CLAMAV_HOST=clamav.invalid`).
- **Files are not kept.** Render's disk is wiped on every restart and deploy.
- **Sleep.** Render stops the service after 15 minutes without a request; the first request then
  waits about a minute. An uptime monitor (UptimeRobot, every 5 minutes) on
  `https://<vercel address>/v1/health` keeps it awake.
- **No backups yet.** Supabase's free plan keeps none, and the nightly backup of ADR 0023 ran on
  the server.
- **Email** may land in spam (no own domain), and Render's free plan blocks ports 25, 465 and
  587, so Brevo is reached on 2525.

## Set it up (about 30 minutes, all in the browser)

Every password, key and connection string goes into the provider's own settings page and your
password manager, never into the repository or a chat.

1. **Supabase.** New project, region Frankfurt (eu-central-1). Save the database password.
   Project Settings → Database → Connection string → **Session pooler** (IPv4, port 5432): copy
   it and put the password in it. That is `DATABASE_URL`.
2. **Brevo.** Create the account, add and confirm a sender address (`MAIL_FROM_ADDRESS`).
   SMTP & API → SMTP: note the login, generate an SMTP key. `SMTP_URL` is
   `smtp://LOGIN:KEY@smtp-relay.brevo.com:2525` (URL-encode an `@` in the login as `%40`).
3. **Render.** Sign in with GitHub. New → **Blueprint** → this repository, branch `main`. It reads
   `render.yaml` and asks for the values marked `sync: false`: `DATABASE_URL`, `SMTP_URL`,
   `MAIL_FROM_ADDRESS`, and for now `https://example.com` in `WEB_ORIGIN` and `API_PUBLIC_URL`
   (step 5 sets the real address). Apply. Copy the service's address, such as
   `https://omniva-api.onrender.com`. Open the service's Environment page and copy
   `LOCAL_MASTER_KEY` into your password manager: without it no stored file or sensitive field
   can be read again.
4. **Vercel.** Sign in with GitHub. Add New → Project → this repository. Root Directory:
   `apps/web`. Environment variable `OMNIVA_API_PROXY_URL` = the Render address from step 3.
   Deploy. Copy the address, such as `https://omniva-xyz.vercel.app`.
5. **Render again.** Set `WEB_ORIGIN` and `API_PUBLIC_URL` to the Vercel address. Save; Render
   redeploys.
6. **Check.** `https://<vercel address>/v1/health` reports `"status":"ok"`. Sign up, get the
   verification email (check spam), sign in.
7. **Keep it awake.** UptimeRobot → New monitor → HTTP(s), URL
   `https://<vercel address>/v1/health`, every 5 minutes.
