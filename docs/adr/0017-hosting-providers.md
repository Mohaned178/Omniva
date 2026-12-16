# Hosting providers for the beta: Neon, Render, Cloudflare R2, Mailgun EU, AWS KMS

From the beta: Neon PostgreSQL in Frankfurt with a 14-day history window; Render in Frankfurt for the web, API and worker services; Cloudflare R2 with an EU-jurisdiction bucket for files; Mailgun EU region for sending and receiving email (Lettermint as fallback); AWS KMS in Frankfurt with one master key protecting per-workspace data keys; ClamAV inside the worker; Sentry EU region and a free uptime monitor; Render Key Value (Valkey) in Frankfurt for Redis (ADR 0020), on the free instance for staging and beta because its contents are disposable, upgrading to the paid Starter only if memory or restarts become a problem. Development is local in Docker and staging uses free tiers with no real data, so cost is $0 until the beta and an estimated $55–80/month after (to confirm at account setup). Everything sits on standard PostgreSQL, S3-compatible storage and ordinary containers, so any provider can be replaced without a rewrite.

## Considered Options

- Render PostgreSQL: recovery window of 3–7 days fails the approved 14-day requirement.
- Vercel for Next.js: free plan limited to non-commercial use.
- Railway: cheaper, but EU availability on the lower plan could not be confirmed.
- Online malware scanners: would send users' documents to a third party.
- Upstash for Redis: generous free tier, but Frankfurt availability unconfirmed, traffic over the public internet, and one more vendor.

## Consequences

- Neon is a US company; data stays in Frankfurt. EU-owned providers can be researched if sovereignty becomes a requirement.

## Update, 15 Dec 2026: superseded for now by ADR 0023

[ADR 0023](0023-free-public-hosting-on-one-oracle-vm.md) puts the first public launch on one free Oracle VM instead of Neon, Render, Mailgun and AWS KMS. This record stays as the paid set-up Omniva moves back to when users, load or money call for it. ADR 0023 lists the triggers.
