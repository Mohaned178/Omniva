import { z } from 'zod';

/**
 * The tables a restore must always hold, whatever the manifest lists: the people, their
 * workspaces and Records, what links them, the reminders that reached them, their files and their
 * history. `deploy/backup.sh` counts every table, so a manifest that leaves one of these out
 * came from a script that has fallen behind.
 */
export const REQUIRED_TABLES = [
  'user',
  'workspace',
  'member',
  'record',
  'link',
  'reminder_delivery',
  'stored_file',
  'activity_entry',
] as const;

const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);

/**
 * What `deploy/backup.sh` writes beside each backup (spec, Operations): counted in the same
 * database snapshot the dump was taken from, so a faithful restore matches it exactly. It holds
 * table names, counts, sizes and checksums, never a row's content.
 */
export const BackupManifestSchema = z.object({
  version: z.literal(1),
  createdAt: z.iso.datetime(),
  /** The release (commit SHA) that was running. */
  release: z.string().min(1),
  /** Each file of the backup. `sha256` is of the encrypted object kept in the bucket. */
  artifacts: z.array(
    z.object({
      name: z.string().min(1),
      bytes: z.number().int().nonnegative(),
      encryptedBytes: z.number().int().nonnegative(),
      sha256: Sha256Schema,
    }),
  ),
  /** Names of the migrations applied, from `_prisma_migrations`. */
  migrations: z.array(z.string().min(1)),
  /** The rows in each table of the `public` schema. */
  rows: z.record(z.string().min(1), z.number().int().nonnegative()),
  /** The entries in the archive of the files volume, counted by tar when it was made. */
  files: z.object({ entries: z.number().int().nonnegative() }),
});

export type BackupManifest = z.infer<typeof BackupManifestSchema>;
