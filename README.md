# Omniva

[![CI](https://github.com/Mohaned178/Omniva/actions/workflows/ci.yml/badge.svg)](https://github.com/Mohaned178/Omniva/actions/workflows/ci.yml)

**Your life, all in one place, and connected.**

Omniva is a Personal Life Management Platform: one private place where the different areas of a
person's life are kept and connected, so that what you know in one area supports the others. It
is for individuals, and above all for people with a lot to keep track of: the documents, the
cars and homes, the subscriptions, the bills, the trips and the people that make up an ordinary,
busy life. It is useful without any AI, and it grows with you.

**Live site:** <https://omniva-seven.vercel.app>. It is free to use and runs on free hosting plans,
so read [what the live site can't do yet](#the-live-site) first.

![The Overview: what needs a decision, what is coming up, and your areas](docs/design/screenshots/m3/review-e/overview-desktop.png)

### Why it is different

- **Connected records.** Everything is a record, and records link to each other. A car holds its
  insurance, its loan, its warranty and the person who services it, and its cost of ownership
  comes from what is linked to it. A record lives in one place and is shown wherever it is
  relevant, never copied.
- **Reminders you can trust.** A reminder stays on your Overview until you mark it handled. Each
  one is sent once and only once, and a daily check rebuilds anything that was missed, so a
  renewal or an expiry does not slip past quietly ([ADR 0012](docs/adr/0012-reminder-delivery-guarantees.md)).
- **Privacy.** Your data is yours: nothing is shared unless you share it, and nothing is sold.
  Each workspace is isolated from every other, in two independent layers
  ([ADR 0009](docs/adr/0009-workspace-isolation-in-two-layers.md)). Stored files and sensitive
  fields are encrypted with a key of their own for each workspace
  ([ADR 0013](docs/adr/0013-per-workspace-encryption-keys.md)). Omniva holds that key, so this is
  not end-to-end encryption, and the app says so.

<table>
  <tr>
    <td width="50%"><img src="docs/design/screenshots/m6/d31-icons/record-header-picture-desktop.png" alt="A record: a car with its important dates, connected records and files"></td>
    <td width="50%"><img src="docs/design/screenshots/m6/d31-icons/recurring-desktop.png" alt="Recurring: every commitment on a cycle, with what is expected each month and year"></td>
  </tr>
  <tr>
    <td align="center">A record, with its important dates, what is connected to it and its files</td>
    <td align="center">Recurring: everything you are committed to on a cycle, in one place</td>
  </tr>
</table>

## Features

The names below are the app's own, defined in [`GLOSSARY.md`](GLOSSARY.md).

- **Overview**: what needs your decision, what is coming up, what changed, and your areas, at a
  glance.
- **Records and areas**: documents, assets, subscriptions, finance, home, productivity, travel,
  people and a General area. Make your own types and fields, add tags, and archive what you no
  longer need.
- **Important dates and reminders**: every record keeps its important dates (a passport's expiry,
  a warranty's end, a renewal) and reminds you before each one. Snooze a reminder or mark it
  handled; set quiet hours and a weekly digest.
- **Recurring**: every subscription, insurance, loan and membership with what it is expected to
  cost each month and each year, its renewals in date order and its price history. Tick the
  services you pay for to add many at once.
- **Costs**: each record shows its cost of ownership, what it has cost so far and what it is
  expected to cost, and what each figure includes. Money in Omniva is expected, never paid.
- **Tasks**: things to do, with due dates. A task past its date is overdue. Cancelling a
  subscription, tracking a warranty claim or finding a missing date all become tasks.
- **Plan**: a trip or a move groups records from many areas, and a Trip check says whether the
  passports and the insurance cover the dates.
- **Inbox**: capture a thought, a photo or a forwarded email, and sort it into a record when you
  are ready.
- **People**: the people in your life, linked to the records they belong to.
- **Files**: attach files to records. Each one is scanned for viruses before you can open it.
- **Calendar**: every important date in one calendar, and a private feed for your own calendar
  app.
- **Search**: one search across your records.
- **Activity**: a history of every change, kept without the values of sensitive fields.
- **Your data**: import a spreadsheet of subscriptions, take everything out in a full export,
  turn on a second factor, and delete your account and everything in it.

## The live site

<https://omniva-seven.vercel.app> runs on free plans: the web app on Vercel, the API and the
worker on Render, and the database on Supabase (EU). See
[`docs/operations/free-managed-hosting.md`](docs/operations/free-managed-hosting.md) for how it is
set up. The free plans mean, for now:

- **The first visit after a quiet spell can take about a minute** while the API wakes up.
- **File uploads are held.** There is no virus scanner on the free plan, and Omniva never lets
  you open a file it has not scanned.
- **No backups yet.** Keep your own copy of anything important (Settings, Your data, Download my
  data).
- **Emails may land in spam.** They come from a free sender, so check your spam folder for the
  verification link.

Everything else works: records, important dates and reminders, Recurring, Tasks, Plan, People,
Calendar, Search and the export.

## Quick start

You need Node.js 24 and Docker. Five commands take you from a clone to signing in:

```sh
git clone https://github.com/Mohaned178/Omniva.git
cd Omniva
corepack enable
pnpm install
pnpm dev
```

`pnpm dev` starts PostgreSQL, Valkey, MinIO, Mailpit and ClamAV in Docker, applies the database
migrations, and runs the web app, the API and the worker. Then:

1. Open <http://localhost:3000/sign-up> and create an account.
2. Open Mailpit at <http://localhost:58025>, open the verification email and follow its link.
   Mailpit catches all the email Omniva sends locally, so nothing leaves your machine.
3. Sign in at <http://localhost:3000/sign-in>.

ClamAV downloads its virus signatures the first time it starts, which takes a few minutes. Files
can be attached once it is ready. Stop the services with `pnpm services:down`.

| Service         | Address                         |
| --------------- | ------------------------------- |
| Web app         | http://localhost:3000           |
| API             | http://localhost:4000/v1        |
| Mailpit (email) | http://localhost:58025          |
| MinIO console   | http://localhost:59001          |
| PostgreSQL      | localhost:55432 (omniva/omniva) |
| Valkey (Redis)  | localhost:56379                 |

Host ports avoid the defaults so a natively installed PostgreSQL or Redis keeps working. Change
them, or the API settings in `.env.example`, by copying values into a `.env` file. Open
<http://localhost:3000/health> to see whether each part is reachable.

## Architecture

This is how the live site runs, on free plans:

```mermaid
flowchart LR
  browser([Browser])
  web["Web app, Next.js<br/>Vercel"]
  api["API, NestJS /v1<br/>Render"]
  worker["Worker, same codebase<br/>Render, same instance"]
  pg[("PostgreSQL<br/>Supabase, EU<br/>records and the job queue")]
  kv[("Valkey / Redis<br/>Render Key Value<br/>rate limits, sessions")]
  mail["Email<br/>Brevo"]

  browser --> web
  web -- "/v1, same origin" --> api
  api --> pg
  api --> kv
  worker --> pg
  worker --> mail
```

- **The web app holds no user data** ([ADR 0019](docs/adr/0019-web-server-holds-no-user-data.md)). It
  forwards `/v1` to the API, so the browser sees one address and the session cookie stays
  first-party.
- **The API and the worker are one codebase run as two processes** ([ADR 0006](docs/adr/0006-modular-monolith.md)).
  On the free plan they share one Render instance: it applies the database migrations, then
  starts the worker beside the API (`apps/api/render-start.sh`). The worker queues its jobs in
  PostgreSQL with pg-boss, so no separate queue service is needed.
- **Every query runs as a restricted database role** that row-level security always applies to,
  and a transaction refuses to run if the connection could bypass it
  ([ADR 0009](docs/adr/0009-workspace-isolation-in-two-layers.md)).
- **Locally**, `pnpm dev` runs the same parts in Docker, plus MinIO for files, ClamAV to scan them
  and Mailpit to catch email.

## Run your own copy

- **Free, on managed services** (what the live site uses): Vercel, Render and Supabase, set up
  from `render.yaml` and `apps/web/vercel.json`. Follow
  [`docs/operations/free-managed-hosting.md`](docs/operations/free-managed-hosting.md). It takes
  about 30 minutes, and every account and secret stays yours.
- **On one server of your own**: Caddy, the web app, the API, the worker, PostgreSQL, Valkey and
  ClamAV in Docker, with backups and file uploads. See [`deploy/`](deploy/) and the
  [runbook](docs/operations/runbook.md).

Decisions are recorded in [`docs/adr/`](docs/adr/). The ones to read first:

- [0006 A modular monolith with a separate worker process](docs/adr/0006-modular-monolith.md)
- [0009 Workspace isolation in two independent layers on one shared database](docs/adr/0009-workspace-isolation-in-two-layers.md)
- [0012 Reminder delivery: a rebuildable schedule, idempotent sends, daily reconciliation](docs/adr/0012-reminder-delivery-guarantees.md)
- [0013 Per-workspace encryption keys for files and sensitive fields](docs/adr/0013-per-workspace-encryption-keys.md)
- [0019 The Next.js server never touches user data](docs/adr/0019-web-server-holds-no-user-data.md)
- [0022 The interface looks like a risograph print on cream paper](docs/adr/0022-riso-visual-direction.md)
- [0023 Omniva launches publicly on one free Oracle VM, for $0 a month](docs/adr/0023-free-public-hosting-on-one-oracle-vm.md).
  On 16 Dec 2026 the launch moved to free Vercel, Render and Supabase instead, because the
  Oracle account could not be used: see [`docs/operations/free-managed-hosting.md`](docs/operations/free-managed-hosting.md).

For the whole design, read [`omniva-system-design.html`](omniva-system-design.html) and the
[MVP spec](docs/specs/0001-omniva-mvp.md). What Omniva is for is in
[`omniva-product-definition.html`](omniva-product-definition.html), and its vocabulary in
[`GLOSSARY.md`](GLOSSARY.md).

### Layout

| Path                    | What it is                                                    |
| ----------------------- | ------------------------------------------------------------- |
| `apps/api`              | NestJS API and worker: one codebase, two processes (ADR 0006) |
| `apps/web`              | Next.js web app; holds no user data (ADR 0019)                |
| `packages/domain-types` | Shared domain types                                           |
| `packages/schemas`      | Shared Zod schemas: the one definition of every API shape     |
| `packages/domain-rules` | Pure domain rules, no framework or I/O                        |
| `packages/api-client`   | Typed API client, generated from the API's OpenAPI document   |

## How it is tested

Tests run at three seams, each at the highest level that fits:

1. **Seam 1, the API and worker.** Real requests to `/v1` against real PostgreSQL and Valkey,
   with the worker running. An isolation suite proves that one workspace can never read another's
   data, and it gates every build ([ADR 0018](docs/adr/0018-isolation-tests-gate-every-build.md)).
2. **Seam 2, domain rules.** Pure rules (dates, reminders, money, lifecycle states), including
   property-based tests.
3. **Seam 3, browser journeys.** A real browser walks through the app, with accessibility checks
   (axe) on every page.

| Command                 | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `pnpm lint`             | ESLint                                                               |
| `pnpm typecheck`        | TypeScript in every package                                          |
| `pnpm test:seam2`       | Seam 2: domain rules, including property-based tests                 |
| `pnpm test:seam1`       | Seam 1: the /v1 API and worker on real PostgreSQL and Valkey (Docker) |
| `pnpm test:seam3`       | Seam 3: browser journeys with axe; builds the web app and starts the API and worker on ports 3100 and 4100 (Docker services must be up) |
| `pnpm generate`         | Regenerates the Prisma client, OpenAPI document and API client       |
| `pnpm check:generated`  | Fails if the committed OpenAPI document or client is out of date     |
| `pnpm check:migrations` | Fails if an existing migration was edited (forward-only)             |

CI runs all of these on every pull request. Seam 1 runs as five parallel shards and Seam 3 as
two, and a pull request that only changes `apps/web/`, `docs/`, `graphify-out/`, `handbook/` or
Markdown files skips Seam 1.

## Contributing, security and license

- [`CONTRIBUTING.md`](CONTRIBUTING.md): how to contribute. Code follows
  [`CODING_STANDARDS.md`](CODING_STANDARDS.md).
- [`SECURITY.md`](SECURITY.md): how to report a vulnerability.
- [`LICENSE`](LICENSE): AGPL-3.0.
