import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackupManifest } from '../../src/platform/restore-drill/backup-manifest.js';
import type {
  RestoredBackup,
  RestoredBackups,
} from '../../src/platform/restore-drill/restored-backups.js';
import { restoreDrill } from '../../src/platform/restore-drill/restore-drill.js';
import { manifestOf } from './support/backup-manifests.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { RecordingAlerts } from './support/recording-alerts.js';
import { TEST_DATABASE_URL } from './support/test-environment.js';
import { signedInUser } from './support/users.js';

/** Stands in for the server's restore: "restores" to a database the test chose, and notes each discard. */
class ChosenRestore implements RestoredBackups {
  discarded = 0;

  constructor(
    private readonly connectionString: string,
    private readonly manifest: BackupManifest,
  ) {}

  newest(): Promise<RestoredBackup> {
    return Promise.resolve({
      connectionString: this.connectionString,
      manifest: this.manifest,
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

async function onDatabase(connectionString: string, statement: string): Promise<void> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

/**
 * The monthly restore drill (spec, Operations): the newest backup is restored into a
 * throwaway PostgreSQL, and the restored database is checked against the backup's manifest:
 * its migrations, its isolation policies and the number of rows in every table.
 */
describe('the restore drill', () => {
  const made: string[] = [];
  let manifest: BackupManifest;

  beforeAll(async () => {
    // Production holds at least a user and their workspace.
    const omniva = await OmnivaHarness.start();
    await signedInUser(omniva);
    await omniva.stop();
    manifest = await manifestOf(TEST_DATABASE_URL);
  });
  afterAll(async () => {
    for (const url of made) {
      await onMaintenanceDatabase(`DROP DATABASE IF EXISTS ${new URL(url).pathname.slice(1)}`);
    }
  });

  it('passes for a faithful restore, raises no alert, and throws the restore away', async () => {
    const restores = new ChosenRestore(TEST_DATABASE_URL, manifest);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.checks.filter(({ passed }) => !passed)).toEqual([]);
    expect(outcome.passed).toBe(true);
    expect(outcome.checks.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        'manifest',
        'migrations',
        'isolation',
        'user',
        'workspace',
        'record',
      ]),
    );
    expect(restores.discarded).toBe(1);
    expect(alerts.named('restore-drill.failed')).toEqual([]);
  });

  it('fails, and alerts, when the restore lacks rows the backup held', async () => {
    const restored = await anotherDatabase({ migrated: true });
    made.push(restored);
    const restores = new ChosenRestore(restored, manifest);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'migrations')?.passed).toBe(true);
    expect(outcome.checks.find(({ name }) => name === 'isolation')?.passed).toBe(true);
    expect(outcome.checks.find(({ name }) => name === 'user')?.passed).toBe(false);
    expect(alerts.named('restore-drill.failed')).toEqual([
      {
        name: 'restore-drill.failed',
        details: { failed: expect.stringContaining('user') as string },
      },
    ]);
    expect(restores.discarded).toBe(1);
  });

  it('fails when the restore holds more rows than the backup counted', async () => {
    const emptied = await anotherDatabase({ migrated: true });
    made.push(emptied);
    // The backup counted no rows, but the database restored holds some: not the one backed up.
    const restores = new ChosenRestore(TEST_DATABASE_URL, await manifestOf(emptied));
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'user')?.passed).toBe(false);
  });

  it('fails, and alerts, when the restore has none of the tables', async () => {
    const restored = await anotherDatabase({ migrated: false });
    made.push(restored);
    const restores = new ChosenRestore(restored, manifest);
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(
      outcome.checks
        .filter(({ name }) => name !== 'manifest' && name !== 'extra-tables')
        .every(({ passed }) => !passed),
    ).toBe(true);
    expect(alerts.named('restore-drill.failed')).toHaveLength(1);
    expect(restores.discarded).toBe(1);
  });

  it('fails when a migration the backup held is missing from the restore', async () => {
    const restores = new ChosenRestore(TEST_DATABASE_URL, {
      ...manifest,
      migrations: [...manifest.migrations, '29990101000000_never_applied'],
    });
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'migrations')).toMatchObject({
      passed: false,
      detail: expect.stringContaining('1 of') as string,
    });
  });

  it('fails when the restore holds a migration the backup did not', async () => {
    const [, ...fewer] = manifest.migrations;
    const restores = new ChosenRestore(TEST_DATABASE_URL, { ...manifest, migrations: fewer });
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.checks.find(({ name }) => name === 'migrations')?.passed).toBe(false);
  });

  it('fails when the restore holds a table the backup did not count', async () => {
    const { workspace: _workspace, ...withoutWorkspace } = manifest.rows;
    const restores = new ChosenRestore(TEST_DATABASE_URL, { ...manifest, rows: withoutWorkspace });
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'manifest')?.passed).toBe(false);
  });

  it('fails when a workspace-owned table in the restore lacks forced row-level security', async () => {
    const restored = await anotherDatabase({ migrated: true });
    made.push(restored);
    await onDatabase(restored, 'CREATE TABLE leaky_note (id int, workspace_id uuid)');
    const alerts = new RecordingAlerts();

    const outcome = await restoreDrill({
      restores: new ChosenRestore(restored, await manifestOf(restored)),
      alerts,
    });

    expect(outcome.passed).toBe(false);
    expect(outcome.checks.find(({ name }) => name === 'isolation')).toEqual({
      name: 'isolation',
      passed: false,
      detail: expect.stringContaining('leaky_note') as string,
    });
    expect(alerts.named('restore-drill.failed')[0]?.details.failed).toContain('isolation');
  });

  it('fails, and alerts, when no backup can be restored at all', async () => {
    const alerts = new RecordingAlerts();
    const restores: RestoredBackups = {
      newest: () => Promise.reject(new Error('There is no backup')),
    };

    const outcome = await restoreDrill({ restores, alerts });

    expect(outcome.passed).toBe(false);
    expect(alerts.named('restore-drill.failed')).toEqual([
      { name: 'restore-drill.failed', details: { failed: 'restore' } },
    ]);
  });
});
