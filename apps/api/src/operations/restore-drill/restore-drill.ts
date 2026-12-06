import pg from 'pg';
import type { OperationalAlerts } from '../../platform/alerts/operational-alerts.js';
import type { DatabaseBranches, RestoredDatabase } from './database-branches.js';

const FAILED_ALERT = 'restore-drill.failed';
/** What the alert names when not even a branch could be restored. */
const RESTORE_STEP = 'restore';
/** What the alert names when the databases could not be reached to compare them. */
const COMPARE_STEP = 'compare';

/**
 * The tables whose rows a restore must hold, each with when a row came to be: the people,
 * their workspaces and Records, what links them, the reminders that reached them, their files
 * and their history.
 */
const CHECKED_TABLES = [
  { table: 'user', madeAt: 'created_at' },
  { table: 'workspace', madeAt: 'created_at' },
  { table: 'member', madeAt: 'created_at' },
  { table: 'record', madeAt: 'created_at' },
  { table: 'link', madeAt: 'created_at' },
  { table: 'reminder_delivery', madeAt: 'delivered_at' },
  { table: 'stored_file', madeAt: 'uploaded_at' },
  { table: 'activity_entry', madeAt: 'occurred_at' },
] as const;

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
  /** The live database, read only for counts. */
  readonly production: string;
  readonly branches: DatabaseBranches;
  /** The past moment to restore to, inside the database's history window. */
  readonly restoreTo: Date;
  readonly alerts: OperationalAlerts;
}

/**
 * The monthly Restore drill (spec, Operations): restores the database to a past moment in a
 * branch of its own, checks that it holds every migration production had then and at least the
 * rows production still has from before it, and nothing from after it, then throws the branch
 * away. A failure alerts the operators. Only counts are read, never a row's content.
 */
export async function restoreDrill({
  production,
  branches,
  restoreTo,
  alerts,
}: RestoreDrill): Promise<DrillOutcome> {
  let restored: RestoredDatabase;
  try {
    restored = await branches.restoredTo(restoreTo);
  } catch {
    alerts.raise({ name: FAILED_ALERT, details: { failed: RESTORE_STEP } });
    return {
      passed: false,
      checks: [{ name: RESTORE_STEP, passed: false, detail: 'no branch could be restored' }],
    };
  }
  try {
    const checks = await checksOf(production, restored.connectionString, restoreTo).catch(() => [
      { name: COMPARE_STEP, passed: false, detail: 'the databases could not be reached' },
    ]);
    const failed = checks.filter(({ passed }) => !passed).map(({ name }) => name);
    if (failed.length > 0)
      alerts.raise({ name: FAILED_ALERT, details: { failed: failed.join(',') } });
    return { passed: failed.length === 0, checks };
  } finally {
    await restored.discard();
  }
}

async function checksOf(production: string, restored: string, point: Date): Promise<DrillCheck[]> {
  const live = await connected(production);
  const copy = await connected(restored);
  try {
    const checks = [await migrationsCheck(live, copy, point)];
    for (const table of CHECKED_TABLES) checks.push(await rowsCheck(live, copy, table, point));
    return checks;
  } finally {
    await Promise.all([live.end(), copy.end()]);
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

async function migrationsCheck(live: pg.Client, copy: pg.Client, point: Date): Promise<DrillCheck> {
  const name = 'migrations';
  const applied = `SELECT migration_name FROM _prisma_migrations
    WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  try {
    const expected = await namesOf(live, `${applied} AND finished_at <= ${AT_POINT}`, [point]);
    const found = await namesOf(copy, applied, []);
    const missing = expected.filter((migration) => !found.includes(migration));
    return {
      name,
      passed: missing.length === 0,
      detail: `${String(found.length)} restored, ${String(missing.length)} of ${String(expected.length)} missing`,
    };
  } catch {
    return { name, passed: false, detail: 'could not be read' };
  }
}

/** The point, as the naive UTC timestamps Omniva's tables keep. */
const AT_POINT = `($1::timestamptz AT TIME ZONE 'UTC')`;

async function namesOf(client: pg.Client, query: string, values: unknown[]): Promise<string[]> {
  const { rows } = await client.query<{ migration_name: string }>(query, values);
  return rows.map((row) => row.migration_name);
}

async function rowsCheck(
  live: pg.Client,
  copy: pg.Client,
  { table, madeAt }: (typeof CHECKED_TABLES)[number],
  point: Date,
): Promise<DrillCheck> {
  const from = live.escapeIdentifier(table);
  const at = live.escapeIdentifier(madeAt);
  try {
    const stillThere = await countOf(
      live,
      `SELECT count(*) FROM ${from} WHERE ${at} <= ${AT_POINT}`,
      point,
    );
    const restored = await countOf(
      copy,
      `SELECT count(*) FROM ${from} WHERE ${at} <= ${AT_POINT}`,
      point,
    );
    const fromAfter = await countOf(
      copy,
      `SELECT count(*) FROM ${from} WHERE ${at} > ${AT_POINT}`,
      point,
    );
    return {
      name: table,
      // Rows deleted since the point are in the restore but no longer in production.
      passed: restored >= stillThere && fromAfter === 0,
      detail: `${String(restored)} restored, ${String(stillThere)} still in production, ${String(fromAfter)} from after`,
    };
  } catch {
    return { name: table, passed: false, detail: 'could not be read' };
  }
}

async function countOf(client: pg.Client, query: string, point: Date): Promise<number> {
  const { rows } = await client.query<{ count: string }>(query, [point.toISOString()]);
  return Number(rows[0]?.count ?? 0);
}
