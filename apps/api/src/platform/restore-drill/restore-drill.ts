import pg from 'pg';
import type { OperationalAlerts } from '../alerts/operational-alerts.js';
import { REQUIRED_TABLES, type BackupManifest } from './backup-manifest.js';
import { unprotected, workspaceOwnedTables } from './isolation-policies.js';
import type { RestoredBackup, RestoredBackups } from './restored-backups.js';

const FAILED_ALERT = 'restore-drill.failed';
/** What the alert names when not even a backup could be restored. */
const RESTORE_STEP = 'restore';
/** What the alert names when the restored database could not be reached to check it. */
const COMPARE_STEP = 'compare';

/** One thing the drill checked. Its detail holds counts and names only, never content. */
export interface DrillCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface DrillOutcome {
  readonly passed: boolean;
  readonly checks: readonly DrillCheck[];
}

export interface RestoreDrill {
  readonly restores: RestoredBackups;
  readonly alerts: OperationalAlerts;
}

/**
 * The monthly Restore drill (spec, Operations): takes the newest backup, restored into a
 * throwaway database, and checks it against the backup's own manifest: every migration the
 * backup held, no other; row-level security on every workspace-owned table; and exactly the rows
 * counted when the backup was taken. Then it throws the restore away. A failure alerts the
 * operators. Only counts and names are read, never a row's content.
 */
export async function restoreDrill({ restores, alerts }: RestoreDrill): Promise<DrillOutcome> {
  let restored: RestoredBackup;
  try {
    restored = await restores.newest();
  } catch {
    alerts.raise({ name: FAILED_ALERT, details: { failed: RESTORE_STEP } });
    return {
      passed: false,
      checks: [{ name: RESTORE_STEP, passed: false, detail: 'no backup could be restored' }],
    };
  }
  try {
    const checks = await checksOf(restored).catch(() => [
      { name: COMPARE_STEP, passed: false, detail: 'the restored database could not be reached' },
    ]);
    const failed = checks.filter(({ passed }) => !passed).map(({ name }) => name);
    if (failed.length > 0)
      alerts.raise({ name: FAILED_ALERT, details: { failed: failed.join(',') } });
    return { passed: failed.length === 0, checks };
  } finally {
    await restored.discard();
  }
}

async function checksOf({ connectionString, manifest }: RestoredBackup): Promise<DrillCheck[]> {
  const copy = await connected(connectionString);
  try {
    const checks = [
      manifestCheck(manifest),
      await migrationsCheck(copy, manifest),
      await isolationCheck(copy),
    ];
    for (const [table, expected] of Object.entries(manifest.rows)) {
      checks.push(await rowsCheck(copy, table, expected));
    }
    checks.push(await extraTablesCheck(copy, manifest));
    return checks;
  } finally {
    await copy.end();
  }
}

async function connected(connectionString: string): Promise<pg.Client> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  // Counts must be of every row: a role that row-level security would filter fails instead.
  await client.query('SET row_security = off');
  await client.query('SET default_transaction_read_only = on');
  return client;
}

/** The manifest counts every table the restore must hold: one that does not came from a stale script. */
function manifestCheck(manifest: BackupManifest): DrillCheck {
  const missing = REQUIRED_TABLES.filter((table) => !(table in manifest.rows));
  return {
    name: 'manifest',
    passed: missing.length === 0 && Object.keys(manifest.rows).length > 0,
    detail: `${String(Object.keys(manifest.rows).length)} tables counted, missing: ${missing.join(',') || 'none'}`,
  };
}

async function migrationsCheck(copy: pg.Client, manifest: BackupManifest): Promise<DrillCheck> {
  const name = 'migrations';
  try {
    const { rows } = await copy.query<{ migration_name: string }>(
      `SELECT migration_name FROM _prisma_migrations
       WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`,
    );
    const found = new Set(rows.map((row) => row.migration_name));
    const expected = new Set(manifest.migrations);
    const missing = [...expected].filter((migration) => !found.has(migration));
    const unexpected = [...found].filter((migration) => !expected.has(migration));
    return {
      name,
      passed: missing.length === 0 && unexpected.length === 0,
      detail: `${String(found.size)} restored, ${String(missing.length)} of ${String(expected.size)} missing, ${String(unexpected.length)} not in the backup`,
    };
  } catch {
    return { name, passed: false, detail: 'could not be read' };
  }
}

/** Row-level security must survive the restore on every workspace-owned table (ADR 0009). */
async function isolationCheck(copy: pg.Client): Promise<DrillCheck> {
  const name = 'isolation';
  try {
    const tables = await workspaceOwnedTables(copy);
    const open = unprotected(tables).map(({ table }) => table);
    return {
      name,
      passed: tables.length > 0 && open.length === 0,
      detail: `${String(tables.length)} workspace-owned tables, unprotected: ${open.join(',') || 'none'}`,
    };
  } catch {
    return { name, passed: false, detail: 'could not be read' };
  }
}

async function rowsCheck(copy: pg.Client, table: string, expected: number): Promise<DrillCheck> {
  try {
    const { rows } = await copy.query<{ count: string }>(
      `SELECT count(*) FROM ${copy.escapeIdentifier(table)}`,
    );
    const restored = Number(rows[0]?.count ?? 0);
    return {
      name: table,
      passed: restored === expected,
      detail: `${String(restored)} restored, ${String(expected)} in the backup`,
    };
  } catch {
    return { name: table, passed: false, detail: 'could not be read' };
  }
}

/** A table in the restore that the backup never counted would be rows nothing checked. */
async function extraTablesCheck(copy: pg.Client, manifest: BackupManifest): Promise<DrillCheck> {
  const name = 'extra-tables';
  try {
    const { rows } = await copy.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
    );
    const extra = rows.map((row) => row.tablename).filter((table) => !(table in manifest.rows));
    return {
      name,
      passed: extra.length === 0,
      detail: `not in the manifest: ${extra.join(',') || 'none'}`,
    };
  } catch {
    return { name, passed: false, detail: 'could not be read' };
  }
}
