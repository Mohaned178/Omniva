import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withDatabaseAdmin } from './support/database-admin.js';
import { PDF_BYTES, PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { arrives, inboxOf, newForwarder } from './support/forwarding.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** A value no earlier run left in the database. */
function unique(): string {
  return randomUUID().slice(0, 8);
}

/**
 * Per-workspace encryption (spec H1 91, M142; ADR 0013): files and Sensitive fields are
 * encrypted with the Workspace key, readable through Omniva while the key exists and by no one
 * once it is shredded.
 */
describe('per-workspace encryption', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  /** The bytes as the member downloads them, following the link the API gives. */
  async function downloaded(user: Visitor, fileWorkspaceId: string, fileId: string) {
    const { data: link } = await user.api.GET(
      '/v1/workspaces/{workspaceId}/files/{fileId}/download-link',
      { params: { path: { workspaceId: fileWorkspaceId, fileId } } },
    );
    return user.follow(link?.url ?? '');
  }

  async function newRecord(typeKey: string, title: string, fields: Record<string, string>) {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data;
  }

  async function recordOf(recordId: string) {
    return me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
  }

  /** Whether any stored record or timeline entry, read as a leak would read it, holds the text. */
  async function isStoredInTheClear(text: string): Promise<boolean> {
    return withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{ found: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM record r WHERE r::text LIKE $1)
             OR EXISTS (SELECT 1 FROM activity_entry a WHERE a::text LIKE $1) AS found`,
        [`%${text}%`],
      );
      return rows[0]?.found ?? true;
    });
  }

  it('keeps an Identity document’s number and a policy number out of the stored records', async () => {
    const documentNumber = `P${unique()}`;
    const policyNumber = `POL-${unique()}`;
    const insurer = `Acme Mutual ${unique()}`;
    const passport = await newRecord('passport', 'My passport', {
      documentNumber,
      issuingCountry: 'NL',
      expiresOn: '2032-01-01',
    });
    const policy = await newRecord('insurance_policy', 'Home insurance', {
      insurer,
      policyNumber,
    });

    const { data: shownPassport } = await recordOf(passport.id);
    const { data: listed } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId }, query: { module: 'subscriptions' } },
    });

    expect(passport.fields).toMatchObject({ documentNumber, issuingCountry: 'NL' });
    expect(shownPassport?.fields).toMatchObject({ documentNumber });
    expect(listed?.records.find(({ id }) => id === policy.id)?.fields).toMatchObject({
      insurer,
      policyNumber,
    });
    expect(await isStoredInTheClear(documentNumber)).toBe(false);
    expect(await isStoredInTheClear(policyNumber)).toBe(false);
    // Fields that are not sensitive stay where search can read them.
    expect(await isStoredInTheClear(insurer)).toBe(true);
  });

  it('notes a change to a Sensitive field on the timeline without what it held', async () => {
    const [oldNumber, newNumber] = [`P${unique()}`, `P${unique()}`];
    const passport = await newRecord('passport', 'My passport', {
      documentNumber: oldNumber,
      expiresOn: '2032-01-01',
    });

    const { data: updated } = await me.api.PATCH(
      '/v1/workspaces/{workspaceId}/records/{recordId}',
      {
        params: { path: { workspaceId, recordId: passport.id } },
        body: {
          title: 'Renewed passport',
          fields: { documentNumber: newNumber, expiresOn: '2032-01-01' },
        },
      },
    );
    const { data: history } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId: passport.id } } },
    );

    expect(updated?.fields).toMatchObject({ documentNumber: newNumber });
    expect(history?.entries.at(-1)?.changes).toEqual([
      { field: 'title', before: 'My passport', after: 'Renewed passport' },
      { field: 'fields.documentNumber', before: null, after: null, isWithheld: true },
    ]);
    expect(await isStoredInTheClear(oldNumber)).toBe(false);
    expect(await isStoredInTheClear(newNumber)).toBe(false);
  });

  it('keeps a file’s bytes encrypted in storage and serves them decrypted to the member', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      name: 'passport-scan.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    await scannedFile(me, workspaceId, uploaded.id);

    const stored = await omniva.storedBytesOf(uploaded.id);
    const fetched = await downloaded(me, workspaceId, uploaded.id);

    expect(stored.includes(PNG_BYTES.subarray(1, 8))).toBe(false);
    expect(stored.length).toBeGreaterThan(PNG_BYTES.length);
    expect(fetched.status).toBe(200);
    expect(Buffer.from(await fetched.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('keeps a file that arrives by forwarded email encrypted too', async () => {
    const forwarder = await newForwarder(omniva);

    await arrives(omniva, forwarder, {
      from: forwarder.email,
      subject: 'Lease',
      attachments: [{ name: 'lease.pdf', mediaType: 'application/pdf', bytes: PDF_BYTES }],
    });
    const [capture] = await inboxOf(forwarder);
    const [file] = capture?.files ?? [];
    await scannedFile(forwarder.visitor, forwarder.workspaceId, file?.id ?? '');

    const stored = await omniva.storedBytesOf(file?.id ?? '');
    const fetched = await downloaded(forwarder.visitor, forwarder.workspaceId, file?.id ?? '');

    expect(stored.includes(Buffer.from('%PDF'))).toBe(false);
    expect(Buffer.from(await fetched.arrayBuffer())).toEqual(PDF_BYTES);
  });

  it('reads a workspace’s files and Sensitive fields with its key, and nothing once it is shredded', async () => {
    const leaving = await signedInUser(omniva);
    const leavingWorkspaceId = (await currentSessionOf(leaving)).personalWorkspace.id;
    const documentNumber = `P${unique()}`;
    const { data: passport } = await leaving.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: leavingWorkspaceId } },
      body: { typeKey: 'passport', title: 'Passport', fields: { documentNumber } },
    });
    if (!passport) throw new Error('The passport was not created');
    const scan = await uploadedFile(leaving, leavingWorkspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: passport.id,
    });
    await scannedFile(leaving, leavingWorkspaceId, scan.id);
    const mine = await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES });
    await scannedFile(me, workspaceId, mine.id);
    const passportNow = () =>
      leaving.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: leavingWorkspaceId, recordId: passport.id } },
      });
    const withKey = await downloaded(leaving, leavingWorkspaceId, scan.id);
    const shownWithKey = await passportNow();

    await omniva.shredWorkspaceKey(leavingWorkspaceId);
    await omniva.shredWorkspaceKey(leavingWorkspaceId);

    const shredded = await downloaded(leaving, leavingWorkspaceId, scan.id);
    const shownShredded = await passportNow();
    const othersFile = await downloaded(me, workspaceId, mine.id);

    expect(withKey.status).toBe(200);
    expect(Buffer.from(await withKey.arrayBuffer())).toEqual(PNG_BYTES);
    expect(shownWithKey.data?.fields).toMatchObject({ documentNumber });
    expect(shredded.status).toBe(410);
    expect(await shredded.json()).toMatchObject({ code: 'WORKSPACE_KEY_SHREDDED' });
    expect(shownShredded.response.status).toBe(410);
    expect(JSON.stringify(shownShredded.error)).not.toContain(documentNumber);
    expect(await omniva.storedBytesOf(scan.id)).not.toEqual(PNG_BYTES);
    // Another workspace's key is its own: shredding one leaves the rest readable.
    expect(Buffer.from(await othersFile.arrayBuffer())).toEqual(PNG_BYTES);
  });
});
