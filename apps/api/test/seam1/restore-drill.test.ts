import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  DatabaseBranches,
  RestoredDatabase,
} from '../../src/operations/restore-drill/database-branches.js';
import { restoreDrill } from '../../src/operations/restore-drill/restore-drill.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { RecordingAlerts } from './support/recording-alerts.js';
import { TEST_DATABASE_URL } from './support/test-environment.js';
import { signedInUser } from './support/users.js';

/** Long after anything the tests make, so the whole test database counts as before it. */
const RESTORE_POINT = new Date('9000-01-01T00:00:00.000Z');

/** Stands in for Neon: "restores" to a database the test chose, and notes each discard. */
class ChosenDatabase implements DatabaseBranches {
  discarded = 0;
  readonly asked: Date[] = [];

  constructor(private readonly connectionString: string) {}

  restoredTo(point: Date): Promise<RestoredDatabase> {
    this.asked.push(point);
    return Promise.resolve({
      connectionString: this.connectionString,
      discard: () => {
        this.discarded += 1;
        return Promise.resolve();
      },
    });
  }
}

async function onMaintenanceDatabase(statement: string): Promise<void> {
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/** A database of its own: with every migration applied but no rows, or with nothing at all. */
async function anotherDatabase({ migrated }: { migrated: boolean }): Promise<string> {
  const name = `omniva_drill_${randomUUID().replaceAll('-', '')}`;
  await onMaintenanceDatabase(`CREATE DATABASE ${name}`);
  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${name}`;
  if (migrated) {
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: url.toString() },
      stdio: 'ignore',
      shell: process.platform === 'win32',
    });
  }
  return url.toString();
}

/**
 * The automated monthly restore drill (spec, Operations): the database is restored to a past
 * moment in a branch of its own, checked against production, and the branch thrown away.
 */
describe('the restore drill', () => {
  const made: string[] = [];

  beforeAll(async () => {
    // Production holds at least a user and their workspace.
    const omniva = await OmnivaHarness.start();
    await signedInUser(omniva);
    await omniva.stop();
  });
  afterAll(async () => {
    for (const url of made) {
      await onMaintenanceDatabase(`DROP DATABASE IF EXISTS ${new URL(url).pathname.slice(1)}`);
    }
  });

  it('passes for a faithful restore, raises no alert, and throws the branch away', async () => {
    const branches = new ChosenDatabase(TEST_DATABASE_URL);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({
      production: TEST_DATABASE_URL,
      branches,
      restoreTo: RESTORE_POINT,
      alerts,
    });

    expect(outcome.checks.filter(({ passed }) => !passed)).toEqual([]);
    expect(outcome.passed).toBe(true);
    expect(outcome.checks.map(({ name }) => name)).toEqual(
      expect.arrayContaining(['migrations', 'user', 'workspace', 'record']),
    );
    expect(branches.asked).toEqual([RESTORE_POINT]);
    expect(branches.discarded).toBe(1);
    expect(alerts.named('restore-drill.failed')).toEqual([]);
  });

  it('fails, and alerts, when the restore lacks rows production had at that moment', async () => {
    const restored = await anotherDatabase({ migrated: true });
    made.push(restored);
    const branches = new ChosenDatabase(restored);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({
      production: TEST_DATABASE_URL,
      branches,
      restoreTo: RESTORE_POINT,
      alerts,
    });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'migrations')?.passed).toBe(true);
    expect(outcome.checks.find(({ name }) => name === 'user')?.passed).toBe(false);
    expect(alerts.named('restore-drill.failed')).toEqual([
      {
        name: 'restore-drill.failed',
        details: { failed: expect.stringContaining('user') as string },
      },
    ]);
    expect(branches.discarded).toBe(1);
  });

  it('fails, and alerts, when the restore has none of production’s tables', async () => {
    const restored = await anotherDatabase({ migrated: false });
    made.push(restored);
    const branches = new ChosenDatabase(restored);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({
      production: TEST_DATABASE_URL,
      branches,
      restoreTo: RESTORE_POINT,
      alerts,
    });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.every(({ passed }) => !passed)).toBe(true);
    expect(alerts.named('restore-drill.failed')).toHaveLength(1);
    expect(branches.discarded).toBe(1);
  });

  it('fails, and alerts, when no branch can be restored at all', async () => {
    const alerts = new RecordingAlerts();
    const branches: DatabaseBranches = {
      restoredTo: () => Promise.reject(new Error('The restore window has passed')),
    };

    const outcome = await restoreDrill({
      production: TEST_DATABASE_URL,
      branches,
      restoreTo: RESTORE_POINT,
      alerts,
    });

    expect(outcome.passed).toBe(false);
    expect(alerts.named('restore-drill.failed')).toEqual([
      { name: 'restore-drill.failed', details: { failed: 'restore' } },
    ]);
  });
});
