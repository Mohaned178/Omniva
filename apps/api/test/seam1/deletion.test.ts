import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import type { FullExport } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { tablesHolding, withDatabaseAdmin } from './support/database-admin.js';
import { PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { turnOnTwoFactor } from './support/sign-in-security.js';
import { PASSWORD, currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const EXPORT_TIMEOUT_MS = 30_000;
const POLL_MS = 100;

interface Member {
  readonly visitor: Visitor;
  readonly workspaceId: string;
  readonly userId: string;
  readonly email: string;
  readonly mePersonId: string;
}

/**
 * Deletion is real (spec C36, C37, A18, M142; ADR 0004): a record goes only after its links are
 * seen, and then nothing of it is left in history, search, exports or the calendar feed; a user
 * leaves with everything of theirs, and their workspace's key is shredded (ADR 0013).
 */
describe('real deletion', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return {
      visitor,
      workspaceId: session.personalWorkspace.id,
      userId: session.user.id,
      email: session.user.email,
      mePersonId: session.personalWorkspace.mePersonId,
    };
  }

  async function create(
    { visitor, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string> = {},
  ): Promise<string> {
    const { data, error } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  async function link({ visitor, workspaceId }: Member, fromId: string, toId: string) {
    const { data } = await visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      {
        params: { path: { workspaceId, recordId: fromId } },
        body: { toRecordId: toId, relationship: 'covers' },
      },
    );
    if (!data) throw new Error('The link was not made');
    return data.id;
  }

  async function shownLinkIds({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      { params: { path: { workspaceId, recordId } } },
    );
    return (data?.links ?? []).map(({ id }) => id);
  }

  async function deleteRecord(
    { visitor, workspaceId }: Member,
    recordId: string,
    shown: readonly string[],
  ): Promise<Response> {
    return visitor.raw('POST', '/v1/workspaces/{workspaceId}/records/{recordId}/deletion', {
      params: { workspaceId, recordId },
      body: { shownLinkIds: shown },
    });
  }

  /** Deletes the record as the web app does: after showing its links. */
  async function deletedAfterSeeingLinks(member: Member, recordId: string): Promise<void> {
    const response = await deleteRecord(member, recordId, await shownLinkIds(member, recordId));
    expect(response.status).toBe(204);
  }

  async function recordStatus({ visitor, workspaceId }: Member, recordId: string) {
    const { response } = await visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    return response.status;
  }

  async function historyActions({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId } } },
    );
    return (data?.entries ?? []).map(({ action }) => action);
  }

  /** What the workspace's timeline keeps of records no longer there, read past the API. */
  async function actionsOfRecordsGone({ workspaceId }: Member): Promise<readonly string[]> {
    return withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{ action: string }>(
        `SELECT action FROM activity_entry WHERE workspace_id = $1 AND record_id IS NULL`,
        [workspaceId],
      );
      return rows.map(({ action }) => action);
    });
  }

  async function objectKeysOfFilesOn(recordId: string): Promise<readonly string[]> {
    return withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{ objectKey: string }>(
        'SELECT object_key AS "objectKey" FROM stored_file WHERE record_id = $1',
        [recordId],
      );
      return rows.map(({ objectKey }) => objectKey);
    });
  }

  async function isInStorage(objectKey: string): Promise<boolean> {
    try {
      const stream = await omniva.fileStorage().read(objectKey);
      stream.destroy();
      return true;
    } catch {
      return false;
    }
  }

  async function attachedPhoto({ visitor, workspaceId }: Member, recordId: string) {
    const photo = await uploadedFile(visitor, workspaceId, {
      name: 'secret.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId,
    });
    await scannedFile(visitor, workspaceId, photo.id);
    return photo;
  }

  /** Asks for a full export and waits until it is ready. */
  async function readyExport(member: Member): Promise<string> {
    const requested = await member.visitor.raw('POST', '/v1/workspaces/{workspaceId}/exports', {
      params: { workspaceId: member.workspaceId },
      body: { password: PASSWORD },
    });
    const { id: exportId } = (await requested.json()) as FullExport;
    const deadline = Date.now() + EXPORT_TIMEOUT_MS;
    for (;;) {
      if ((await exportStatus(member, exportId)) === 'ready') return exportId;
      if (Date.now() > deadline) throw new Error('The export was not made in time');
      await sleep(POLL_MS);
    }
  }

  async function exportStatus({ visitor, workspaceId }: Member, exportId: string) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/exports/{exportId}', {
      params: { path: { workspaceId, exportId } },
    });
    return data?.status;
  }

  /** Opens a ready full export, every entry as text. */
  async function textOfExport({ visitor, workspaceId }: Member, exportId: string) {
    const { data: link } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
      { params: { path: { workspaceId, exportId } } },
    );
    const zip = unzipSync(
      new Uint8Array(await (await visitor.follow(link?.url ?? '')).arrayBuffer()),
    );
    return Object.values(zip)
      .map((entry) => new TextDecoder().decode(entry))
      .join('\n');
  }

  /** Asks for a full export, waits for it and opens it, every entry as text. */
  async function exportedText(member: Member): Promise<string> {
    return textOfExport(member, await readyExport(member));
  }

  async function calendarFeedText({ visitor, workspaceId }: Member): Promise<string> {
    const { data } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/calendar-feed', {
      params: { path: { workspaceId } },
      body: { isOn: true, titles: 'full' },
    });
    const response = await omniva.visitor().follow(data?.url ?? '');
    expect(response.status).toBe(200);
    return response.text();
  }

  async function searchText({ visitor, workspaceId }: Member, q: string): Promise<string> {
    const response = await visitor.raw('GET', '/v1/workspaces/{workspaceId}/search', {
      params: { workspaceId },
      query: { q },
    });
    expect(response.status).toBe(200);
    return response.text();
  }

  describe('a record', () => {
    it('is deleted only once every link shown to the user is named, and the linked record stays', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      const policy = await create(member, 'insurance_policy', 'Car insurance');
      const covers = await link(member, policy, car);

      const unseen = await deleteRecord(member, car, []);
      const seen = await deleteRecord(member, car, [covers]);

      expect(unseen.status).toBe(409);
      expect((await unseen.json()) as { code: string }).toMatchObject({
        code: 'LINKS_CHANGED_SINCE_SHOWN',
      });
      expect(seen.status).toBe(204);
      expect(await recordStatus(member, car)).toBe(404);
      expect(await recordStatus(member, policy)).toBe(200);
      expect(await shownLinkIds(member, policy)).toEqual([]);
      expect((await historyActions(member, policy)).at(-1)).toBe('unlinked');
    });

    it('is not deleted while a link the user was not shown has been made since', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      const shown = await shownLinkIds(member, car);
      await link(member, await create(member, 'insurance_policy', 'Car insurance'), car);

      const response = await deleteRecord(member, car, shown);

      expect(response.status).toBe(409);
      expect(await recordStatus(member, car)).toBe(200);
    });

    it('cannot be Me, who stands for the member in their workspace', async () => {
      const member = await newMember();

      const response = await deleteRecord(member, member.mePersonId, []);

      expect(response.status).toBe(409);
      expect((await response.json()) as { code: string }).toMatchObject({
        code: 'ME_CANNOT_BE_DELETED',
      });
      expect(await recordStatus(member, member.mePersonId)).toBe(200);
    });

    it('is not found once it is gone', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      await deletedAfterSeeingLinks(member, car);

      const again = await deleteRecord(member, car, []);

      expect(again.status).toBe(404);
    });

    it('leaves only "a record was deleted" on the Activity Timeline', async () => {
      const member = await newMember();
      const secret = `Diary ${randomUUID()}`;
      const car = await create(member, 'vehicle', secret);
      await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId: car } },
        body: { title: `${secret} renamed` },
      });

      await deletedAfterSeeingLinks(member, car);

      const response = await member.visitor.raw('GET', '/v1/workspaces/{workspaceId}/activity', {
        params: { workspaceId: member.workspaceId },
      });
      const body = await response.text();
      expect(body).not.toContain(secret);
      const { entries } = JSON.parse(body) as { entries: unknown[] };
      expect(entries[0]).toMatchObject({
        action: 'deleted',
        recordId: null,
        recordTitle: null,
        actorUserId: member.userId,
        isUndoable: false,
      });
      // Its creation and change are not kept as entries of a record no longer there.
      expect(await actionsOfRecordsGone(member)).toEqual(['deleted']);
    });

    it('takes its content out of search, the full export and the calendar feed', async () => {
      const member = await newMember();
      // One word, so search reads it as one term.
      const secret = `Hidden${randomUUID().replaceAll('-', '')}`;
      const car = await create(member, 'vehicle', secret, { registrationExpiresOn: '2027-06-01' });
      const policy = await create(member, 'insurance_policy', 'Car insurance');
      await link(member, policy, car);
      expect(await searchText(member, secret)).toContain(secret);
      expect(await calendarFeedText(member)).toContain(secret);

      await deletedAfterSeeingLinks(member, car);

      // Not as the record, nor as the title of a record linked to the policy.
      expect(JSON.parse(await searchText(member, secret))).toEqual({ hits: [] });
      expect(await searchText(member, 'Car insurance')).not.toContain(secret);
      expect(await calendarFeedText(member)).not.toContain(secret);
      const exported = await exportedText(member);
      expect(exported).toContain('Car insurance');
      expect(exported).not.toContain(secret);
      expect(exported).not.toContain(car);
    });

    it('ends at once every full export made before it, which still holds the record', async () => {
      const member = await newMember();
      const secret = `Hidden car ${randomUUID()}`;
      const car = await create(member, 'vehicle', secret);
      const exportedBefore = await readyExport(member);
      expect(await textOfExport(member, exportedBefore)).toContain(secret);

      await deletedAfterSeeingLinks(member, car);

      expect(await exportStatus(member, exportedBefore)).toBe('expired');
      const link = await member.visitor.raw(
        'GET',
        '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
        { params: { workspaceId: member.workspaceId, exportId: exportedBefore } },
      );
      expect(link.status).toBe(410);
    });

    it('takes along the Capture it was sorted from, so its text is gone too', async () => {
      const member = await newMember();
      const typed = `Passport number ${randomUUID()}`;
      const { data: capture } = await member.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/captures',
        { params: { path: { workspaceId: member.workspaceId } }, body: { text: typed } },
      );
      const sorted = await member.visitor.raw(
        'POST',
        '/v1/workspaces/{workspaceId}/captures/{captureId}/sort',
        {
          params: { workspaceId: member.workspaceId, captureId: capture?.id ?? '' },
          body: { typeKey: 'vehicle', title: 'From my inbox', fields: {} },
        },
      );
      expect(sorted.status).toBe(201);
      const { id: car } = (await sorted.json()) as { id: string };

      await deletedAfterSeeingLinks(member, car);

      expect(await exportedText(member)).not.toContain(typed);
      expect(await tablesHolding(typed)).toEqual([]);
    });

    it('takes its files out of storage', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      await attachedPhoto(member, car);
      const [objectKey = ''] = await objectKeysOfFilesOn(car);
      expect(await isInStorage(objectKey)).toBe(true);

      await deletedAfterSeeingLinks(member, car);
      await omniva.filesRemoved();

      expect(await isInStorage(objectKey)).toBe(false);
    });

    it('leaves nothing of itself anywhere in the database', async () => {
      const member = await newMember();
      const secret = `Hidden ${randomUUID()}`;
      const car = await create(member, 'vehicle', secret, { registrationExpiresOn: '2027-06-01' });
      await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId: car } },
        body: { title: `${secret} renamed` },
      });
      await link(member, await create(member, 'insurance_policy', 'Car insurance'), car);
      await attachedPhoto(member, car);
      await omniva.recordChangesPassedOn();

      await deletedAfterSeeingLinks(member, car);
      await omniva.recordChangesPassedOn();

      expect(await tablesHolding(secret)).toEqual([]);
      expect(await tablesHolding(car)).toEqual([]);
    });
  });

  describe('a user', () => {
    async function deleteUser(visitor: Visitor, body: unknown): Promise<Response> {
      return visitor.raw('POST', '/v1/user/deletion', { body });
    }

    it('is asked for the password again, and nothing is deleted when it is wrong', async () => {
      const member = await newMember();

      const response = await deleteUser(member.visitor, { password: 'not the password' });

      expect(response.status).toBe(403);
      expect((await response.json()) as { code: string }).toMatchObject({
        code: 'REAUTHENTICATION_FAILED',
      });
      expect((await member.visitor.api.GET('/v1/session')).response.status).toBe(200);
    });

    it('is asked for the authenticator code as well when two-factor sign-in is on', async () => {
      const member = await newMember();
      const { app } = await turnOnTwoFactor(member.visitor);

      const passwordOnly = await deleteUser(member.visitor, { password: PASSWORD });
      const complete = await deleteUser(member.visitor, {
        password: PASSWORD,
        secondFactor: { method: 'authenticator', code: app.code() },
      });

      expect(passwordOnly.status).toBe(403);
      expect(complete.status).toBe(204);
    });

    it('leaves with everything of theirs, signed out everywhere and unable to sign in', async () => {
      const member = await newMember();
      const secret = `Hidden ${randomUUID()}`;
      const car = await create(member, 'vehicle', secret, { registrationExpiresOn: '2027-06-01' });
      await attachedPhoto(member, car);
      await member.visitor.api.POST('/v1/workspaces/{workspaceId}/captures', {
        params: { path: { workspaceId: member.workspaceId } },
        body: { text: secret },
      });
      const otherDevice = omniva.visitor();
      await otherDevice.api.POST('/v1/auth/sign-in', {
        body: { email: member.email, password: PASSWORD },
      });
      await omniva.recordChangesPassedOn();

      const response = await deleteUser(member.visitor, { password: PASSWORD });

      expect(response.status).toBe(204);
      expect((await member.visitor.api.GET('/v1/session')).response.status).toBe(401);
      expect((await otherDevice.api.GET('/v1/session')).response.status).toBe(401);
      const signIn = await omniva.visitor().api.POST('/v1/auth/sign-in', {
        body: { email: member.email, password: PASSWORD },
      });
      expect(signIn.response.status).toBe(401);
      await omniva.recordChangesPassedOn();
      for (const trace of [secret, member.userId, member.workspaceId, member.email]) {
        expect(await tablesHolding(trace)).toEqual([]);
      }
    });

    it('shreds the workspace key and takes every file out of storage', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      await attachedPhoto(member, car);
      const [objectKey = ''] = await objectKeysOfFilesOn(car);

      await deleteUser(member.visitor, { password: PASSWORD });
      await omniva.filesRemoved();

      expect(await isInStorage(objectKey)).toBe(false);
      const keys = await withDatabaseAdmin(
        async (admin) =>
          (
            await admin.query('SELECT 1 FROM workspace_key WHERE workspace_id = $1', [
              member.workspaceId,
            ])
          ).rowCount,
      );
      expect(keys).toBe(0);
    });
  });
});
