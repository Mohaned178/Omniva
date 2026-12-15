import pg from 'pg';
import { workspaceKeyContext } from './local-key-service.js';
import { openBytes, sealBytes } from './sealed-bytes.js';

export interface MasterKeyRotation {
  /** The address of the database, as its owner. */
  readonly connectionString: string;
  /** The master key the Workspace keys are wrapped with now. */
  readonly oldKey: Buffer;
  /** The master key to wrap them with instead. */
  readonly newKey: Buffer;
}

/** What a rotation did, in counts and workspace ids only: never a key. */
export interface RotationReport {
  /** Workspace keys unwrapped with the old master key and wrapped with the new one. */
  readonly rewrapped: number;
  /** Workspace keys that the new master key already opens: a rotation run before. */
  readonly alreadyRotated: number;
  /** Shredded workspaces, which hold no key to wrap. */
  readonly shredded: number;
  /** Workspaces whose key neither master key opens; left exactly as they were. */
  readonly failed: readonly string[];
}

/**
 * Rotates the local master key (ADR 0013, the runbook's "Rotate the master key"): each Workspace
 * key is unwrapped with the old master key and wrapped again with the new one, in a transaction
 * of its own. What the Workspace keys encrypt is not touched. A wrapped key carries no key id, so
 * a row is told apart by trying the new key first: one it opens was rotated by an earlier run,
 * so running again after any interruption finishes the rest and changes nothing twice.
 */
export async function rotateMasterKey({
  connectionString,
  oldKey,
  newKey,
}: MasterKeyRotation): Promise<RotationReport> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query<{ workspace_id: string }>(
      'SELECT workspace_id FROM workspace_key ORDER BY workspace_id',
    );
    const counts = { rewrapped: 0, alreadyRotated: 0, shredded: 0 };
    const failed: string[] = [];
    for (const { workspace_id: workspaceId } of rows) {
      const outcome = await rotateOne(client, workspaceId, oldKey, newKey);
      if (outcome === 'failed') failed.push(workspaceId);
      else counts[outcome] += 1;
    }
    return { ...counts, failed };
  } finally {
    await client.end();
  }
}

async function rotateOne(
  client: pg.Client,
  workspaceId: string,
  oldKey: Buffer,
  newKey: Buffer,
): Promise<'rewrapped' | 'alreadyRotated' | 'shredded' | 'failed'> {
  await client.query('BEGIN');
  try {
    const { rows } = await client.query<{ wrapped_key: Buffer | null }>(
      'SELECT wrapped_key FROM workspace_key WHERE workspace_id = $1 FOR UPDATE',
      [workspaceId],
    );
    const wrapped = rows[0]?.wrapped_key ?? null;
    if (wrapped === null) {
      await client.query('COMMIT');
      return 'shredded';
    }
    const context = workspaceKeyContext(workspaceId);
    if (opens(newKey, wrapped, context) !== undefined) {
      await client.query('COMMIT');
      return 'alreadyRotated';
    }
    const workspaceKey = opens(oldKey, wrapped, context);
    if (workspaceKey === undefined) {
      await client.query('ROLLBACK');
      return 'failed';
    }
    await client.query('UPDATE workspace_key SET wrapped_key = $2 WHERE workspace_id = $1', [
      workspaceId,
      sealBytes(newKey, workspaceKey, context),
    ]);
    await client.query('COMMIT');
    return 'rewrapped';
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

function opens(masterKey: Buffer, wrapped: Buffer, context: string): Buffer | undefined {
  try {
    return openBytes(masterKey, wrapped, context);
  } catch {
    return undefined;
  }
}
