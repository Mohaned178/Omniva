import pg from 'pg';
import type { BackupManifest } from '../../../src/platform/restore-drill/backup-manifest.js';

/**
 * The manifest `deploy/backup.sh` would write for the database at this address: the row count of
 * every table in `public` and the migrations applied, read as the owner. A test restores to
 * another database and the drill compares it with this.
 */
export async function manifestOf(connectionString: string): Promise<BackupManifest> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query('SET row_security = off');
    const { rows: tables } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    const rows: Record<string, number> = {};
    for (const { tablename } of tables) {
      const { rows: counted } = await client.query<{ count: string }>(
        `SELECT count(*) FROM ${client.escapeIdentifier(tablename)}`,
      );
      rows[tablename] = Number(counted[0]?.count ?? 0);
    }
    const { rows: migrations } = await client.query<{ migration_name: string }>(
      `SELECT migration_name FROM _prisma_migrations
       WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`,
    );
    return {
      version: 1,
      createdAt: '2027-03-01T02:30:00.000Z',
      release: 'a'.repeat(40),
      artifacts: [
        { name: 'database.dump', bytes: 1000, encryptedBytes: 1100, sha256: '0'.repeat(64) },
      ],
      migrations: migrations.map(({ migration_name }) => migration_name),
      rows,
      files: { entries: 0 },
    };
  } finally {
    await client.end();
  }
}
