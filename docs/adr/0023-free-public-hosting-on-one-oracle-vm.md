# Omniva launches publicly on one free Oracle VM, for $0 a month

For the first public launch, open to anybody with real data, everything runs on one Oracle Cloud Always Free ARM server in Frankfurt (4 cores, 24 GB) as a Docker stack: Caddy for HTTPS, the web app, the API, the worker, PostgreSQL 17, Valkey and ClamAV. Files are stored on the server's disk. Nightly backups (a `pg_dump` and a copy of the files, encrypted with `age` to the owner's public key) go to a Cloudflare R2 EU bucket and are deleted after 14 days. Email goes out through Brevo's free SMTP (300 a day) from a verified single sender. Errors go to Sentry EU's free plan, and a free uptime monitor watches `/health`. The address is a free subdomain with HTTPS from Let's Encrypt, and forwarding email into the Inbox stays off until a real domain is bought. Staging is a second compose project on the same server, with synthetic data only. The monthly cost is $0. We chose this over the managed free tiers of [ADR 0017](0017-hosting-providers.md), because Render has no free worker and its free web services sleep after 15 minutes, and Neon's free 100 compute-hours a month run out when the worker polls the database and keeps it awake ([ADR 0015](0015-jobs-queued-in-postgresql.md)). This record supersedes ADR 0017 for now. Everything still sits on standard PostgreSQL, S3-compatible storage and ordinary containers, so a move back is a deploy, not a rewrite.

The master key for per-workspace keys ([ADR 0013](0013-per-workspace-encryption-keys.md)) lives only in the server's secret file (`/srv/omniva/<environment>/.env`, mode 600) and in the owner's password manager, never in Git or backups. The runbook rotates it. Sign-up caps (3 per IP per day, 50 per day site-wide) protect the email quota.

## Considered Options

- Render and Neon free tiers: the worker cannot run free, the web services sleep, and the database hours run out (above).
- Oracle plus AWS KMS: $1 a month a key breaks the $0 rule.
- Files in R2 as well: adds a provider to the live path. R2 holds only encrypted backups, so the free 10 GB lasts longer.

## Risks the owner accepts

| Risk | Mitigation |
|---|---|
| One server: if it fails, Omniva is down, and no reminders go out until it is back | Hourly health check and uptime alerts. The worker sends what is due once it is back, as [ADR 0012](0012-reminder-delivery-guarantees.md) provides. Restore steps are in the runbook and practised monthly. |
| Oracle may reclaim an Always Free server it considers idle, and Frankfurt ARM capacity can be scarce | Watch CPU and memory in Oracle's console. Keep the server set-up as code so it can be rebuilt in under an hour. Upgrading to pay-as-you-go keeps the free resources free and stops the reclaiming; this is the owner's choice at set-up, with a $1 budget alert. |
| Verification and reminder emails can land in spam on a free subdomain | A "check your spam folder" note on sign-up and in Settings. A real domain later is a one-setting change. |
| No paid key service | The master key is kept as described above, and rotated by the runbook. What this gives up is in ADR 0013. |
| Free-plan limits on email and storage | Alerts at 80% of Brevo's 300 emails a day and of R2's free 10 GB. |

## Consequences

- Data written since the last nightly backup is lost on a restore: up to one day.
- Shredding a Workspace key makes its files and Sensitive fields unreadable in Omniva at once, and gone from every backup within 14 days. The public promise stays true.
- Brevo, Cloudflare and Sentry process data; Oracle hosts it. The privacy page names them.
- **What moves Omniva back to ADR 0017's paid set-up:** any one of these.
  - Users: more people than one server's disk and backup window can serve safely, or a customer who needs an uptime promise.
  - Load: memory or CPU under sustained pressure on the VM, or a reminder more than 5 minutes late because of it.
  - Money: the email quota regularly near 80%, or money for a domain and paid tiers (managed database with history, KMS, a second server).

## Update, 16 Dec 2026: the restore drill runs on the server, with its own key

The monthly restore drill does not run on a GitHub runner. The first design had GitHub Actions download the newest backup, which would have needed the owner's private `age` key (or a copy of it) in GitHub's secrets, and would have put a full copy of every user's data on a runner. We chose to keep both off GitHub. Two decisions follow.

**Every backup is encrypted to two `age` recipients.** One is the owner's key, whose private half stays offline in the owner's password manager and is used for a real restore. The other is a drill key, made on the server (`/srv/omniva/backup/drill.key`, mode 600, owner `omniva`) and never leaving it. GitHub Actions only starts the drill once a month over SSH, with the deploy secrets, and reports whether it passed. The server downloads the newest backup, decrypts it with the drill key and restores it into a throwaway PostgreSQL container with no published port, then removes it. No user data, backup or key reaches GitHub.

**What this costs.** Anyone who gets into the server can decrypt every backup in the bucket with the drill key. They could already read the live data and the master key (ADR 0013), so a server compromise gains them nothing new. The backups' encryption protects the bucket: a leaked R2 token, a mistake in the bucket's settings or a breach at Cloudflare shows encrypted files only. It is encryption at rest for backups, not a protection against Omniva's own server, and Omniva holds the keys.

**The window is 14 days, enforced twice.** The backup script deletes backups older than 14 days after each upload, and the R2 bucket has a lifecycle rule that does the same, which the runbook tells the owner to set. A shredded Workspace key (ADR 0013, its update of 15 Dec 2026) is therefore gone from every backup within 14 days. A rotated master key or backup key follows the same rule: the old one is kept 14 days, until the last backup that needs it has expired, then destroyed.

**Alerting uses Sentry's one free cron monitor for the nightly backup.** The free Developer plan includes one cron monitor, so the backup has it: a night that does not run, or fails, alerts. The restore drill sends an error event instead, and the nightly backup raises an alert if no drill has passed in 40 days, since a scheduled GitHub workflow that has been switched off for lack of activity would otherwise go unnoticed.
