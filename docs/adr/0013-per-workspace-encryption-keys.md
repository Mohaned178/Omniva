# Per-workspace encryption keys for files and sensitive fields

On top of encryption in transit and at rest, files and designated sensitive fields (such as identity document and policy numbers) are encrypted by the application with a separate key per workspace, held in a managed key service. Destroying a workspace's key makes that data unreadable in Omniva at once, and gone from every backup within the backup window, which makes "deleting your data really deletes it" true. We accept that these fields cannot be searched, so only truly sensitive fields are encrypted this way. This is not end-to-end encryption and must never be described as such.

## Update, 15 Dec 2026: the local key service, and what backups hold

Two things change with the free public hosting of [ADR 0023](0023-free-public-hosting-on-one-oracle-vm.md).

**A deployed environment may use the local key service.** Its master key is kept as a server secret in each environment's file `/srv/omniva/<environment>/.env` (mode 600) and in the owner's password manager, never in Git or in backups. We chose this over AWS KMS, which costs about $1 a month for a key, because the launch must cost $0. Compared with KMS it gives up three things:

- No hardware-protected key. The master key is a value on the server's disk, not held inside a key service that never reveals it.
- No audit log of key use. KMS records each use of the key. The local service does not.
- A server compromise exposes the master key together with the data it protects. With KMS an attacker needs the key service as well.

Rotation is manual, by the runbook. This is still not end-to-end encryption and must never be described as such: Omniva holds the keys.

**Backups hold wrapped keys, so shredding reaches them within 14 days.** The first version of this record said destroying a key makes the data unreadable "everywhere at once, including backups". That was wrong. A nightly backup contains the wrapped Workspace key, so a backup taken before the shred can still open that workspace's files and Sensitive fields. We chose to expire backups after 14 days rather than keep wrapped keys out of the backups, which would make a restore unable to read any file. So shredding a key makes the data unreadable in Omniva at once, and gone from every backup within 14 days, when the last backup holding the key expires. The public site's promise ("gone from live systems at once and from backups within 14 days") is true as written.
