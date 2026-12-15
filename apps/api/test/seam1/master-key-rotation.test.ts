import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { describe, expect, it } from 'vitest';
import { rotateMasterKey } from '../../src/platform/encryption/rotate-master-key.js';
import { PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { TEST_DATABASE_URL } from './support/test-environment.js';
import { PASSWORD, currentSessionOf, verifiedUser } from './support/users.js';

/** The master key the Seam 1 environment starts with (see support/test-environment.ts). */
const OLD_KEY = Buffer.alloc(32, 'seam1');

async function wrappedKeyOf(workspaceId: string): Promise<Buffer | null> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ wrapped_key: Buffer | null }>(
      'SELECT wrapped_key FROM workspace_key WHERE workspace_id = $1',
      [workspaceId],
    );
    return rows[0]?.wrapped_key ?? null;
  } finally {
    await client.end();
  }
}

/**
 * Rotating the master key (ADR 0013, the runbook's "Rotate the master key"): every Workspace key
 * is unwrapped with the old master key and wrapped again with the new one. What the Workspace
 * keys encrypt is untouched, so every file and Sensitive field reads back as before.
 */
describe('rotating the master key', () => {
  it('lets files and Sensitive fields written before the rotation be read after it', async () => {
    const newKey = randomBytes(32);
    const documentNumber = `P${randomUUID().slice(0, 8)}`;
    const before = await OmnivaHarness.start();
    const email = await verifiedUser(before);
    const writer = before.visitor();
    await writer.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    const workspaceId = (await currentSessionOf(writer)).personalWorkspace.id;
    const { data: passport } = await writer.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'passport', title: 'Passport', fields: { documentNumber } },
    });
    const file = await uploadedFile(writer, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      ...(passport !== undefined && { recordId: passport.id }),
    });
    await scannedFile(writer, workspaceId, file.id);
    const wrappedBefore = await wrappedKeyOf(workspaceId);
    await before.stop();

    const report = await rotateMasterKey({
      connectionString: TEST_DATABASE_URL,
      oldKey: OLD_KEY,
      newKey,
    });

    expect(report.failed).toEqual([]);
    expect(report.rewrapped).toBeGreaterThanOrEqual(1);
    expect(await wrappedKeyOf(workspaceId)).not.toEqual(wrappedBefore);
    const after = await OmnivaHarness.start({
      environment: { LOCAL_MASTER_KEY: newKey.toString('base64') },
    });
    try {
      const reader = after.visitor();
      await reader.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
      const { data: shown } = await reader.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}',
        { params: { path: { workspaceId, recordId: passport?.id ?? '' } } },
      );
      const { data: link } = await reader.api.GET(
        '/v1/workspaces/{workspaceId}/files/{fileId}/download-link',
        { params: { path: { workspaceId, fileId: file.id } } },
      );
      const fetched = await reader.follow(link?.url ?? '');

      expect(shown?.fields).toMatchObject({ documentNumber });
      expect(fetched.status).toBe(200);
      expect(Buffer.from(await fetched.arrayBuffer())).toEqual(PNG_BYTES);
    } finally {
      await after.stop();
    }

    // Put the database back on the key the other tests use.
    await rotateMasterKey({ connectionString: TEST_DATABASE_URL, oldKey: newKey, newKey: OLD_KEY });
  });

  it('is safe to run again: rows already rotated are left as they are', async () => {
    const newKey = randomBytes(32);
    await rotateMasterKey({ connectionString: TEST_DATABASE_URL, oldKey: OLD_KEY, newKey });

    const again = await rotateMasterKey({
      connectionString: TEST_DATABASE_URL,
      oldKey: OLD_KEY,
      newKey,
    });

    expect(again.rewrapped).toBe(0);
    expect(again.alreadyRotated).toBeGreaterThanOrEqual(1);
    expect(again.failed).toEqual([]);
    await rotateMasterKey({ connectionString: TEST_DATABASE_URL, oldKey: newKey, newKey: OLD_KEY });
  });

  it('reports a key neither master key opens, by workspace id only, and changes nothing', async () => {
    const stranger = randomBytes(32);

    const report = await rotateMasterKey({
      connectionString: TEST_DATABASE_URL,
      oldKey: stranger,
      newKey: randomBytes(32),
    });

    expect(report.rewrapped).toBe(0);
    expect(report.failed.length).toBeGreaterThanOrEqual(1);
    // Only workspace ids are named, so the report can be logged.
    expect(report.failed.every((id) => /^[0-9a-f-]{36}$/.test(id))).toBe(true);
  });
});
