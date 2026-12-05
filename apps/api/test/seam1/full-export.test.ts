import { setTimeout as sleep } from 'node:timers/promises';
import { unzipSync } from 'fflate';
import { FullExportDocumentSchema, type FullExport } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { withDatabaseAdmin } from './support/database-admin.js';
import { securityLogKinds, turnOnTwoFactor } from './support/sign-in-security.js';
import { PASSWORD, currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const READY_TIMEOUT_MS = 30_000;
const POLL_MS = 100;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const TOP = 'omniva-export/';

interface Member {
  readonly visitor: Visitor;
  readonly workspaceId: string;
  readonly userId: string;
  readonly email: string;
}

/** The full export: everything as one ZIP, prepared in the background (spec L137). */
describe('the full export', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return {
      visitor,
      workspaceId: session.personalWorkspace.id,
      userId: session.user.id,
      email: session.user.email,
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

  async function requestExport(member: Member, password: string = PASSWORD): Promise<Response> {
    return member.visitor.raw('POST', '/v1/workspaces/{workspaceId}/exports', {
      params: { workspaceId: member.workspaceId },
      body: { password },
    });
  }

  async function requested(member: Member): Promise<FullExport> {
    const response = await requestExport(member);
    expect(response.status).toBe(202);
    return (await response.json()) as FullExport;
  }

  async function exportOf(member: Member, exportId: string): Promise<FullExport> {
    const { data } = await member.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/exports/{exportId}',
      {
        params: { path: { workspaceId: member.workspaceId, exportId } },
      },
    );
    if (!data) throw new Error('The export was not returned');
    return data;
  }

  /** Waits for the worker to make the export. */
  async function readyExport(member: Member, exportId: string): Promise<FullExport> {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    for (;;) {
      const current = await exportOf(member, exportId);
      if (current.status !== 'preparing') return current;
      if (Date.now() > deadline) throw new Error('The export was not made in time');
      await sleep(POLL_MS);
    }
  }

  /** Asks for the export, waits for it and saves it as the browser does, opened as a ZIP. */
  async function zipOf(member: Member): Promise<Record<string, Uint8Array>> {
    const { id } = await requested(member);
    expect((await readyExport(member, id)).status).toBe('ready');
    const response = await download(member, id);
    expect(response.status).toBe(200);
    return unzipSync(new Uint8Array(await response.arrayBuffer()));
  }

  async function download(member: Member, exportId: string): Promise<Response> {
    const { data: link } = await member.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
      { params: { path: { workspaceId: member.workspaceId, exportId } } },
    );
    return member.visitor.follow(link?.url ?? '');
  }

  function text(zip: Record<string, Uint8Array>, name: string): string {
    const entry = zip[`${TOP}${name}`];
    if (entry === undefined) throw new Error(`The ZIP has no ${name}: ${Object.keys(zip).join()}`);
    return new TextDecoder().decode(entry);
  }

  function documentOf(zip: Record<string, Uint8Array>) {
    return FullExportDocumentSchema.parse(JSON.parse(text(zip, 'omniva-export.json')));
  }

  it('asks for the password again, and starts nothing when it is wrong', async () => {
    const member = await newMember();

    const refused = await requestExport(member, 'not the password');

    expect(refused.status).toBe(403);
    expect((await refused.json()) as { code: string }).toMatchObject({
      code: 'REAUTHENTICATION_FAILED',
    });
    const { data } = await member.visitor.api.GET('/v1/workspaces/{workspaceId}/exports', {
      params: { path: { workspaceId: member.workspaceId } },
    });
    expect(data?.exports).toEqual([]);
    expect(await securityLogKinds(member.visitor)).not.toContain('full-export-made');
  });

  it('asks for the authenticator code as well when two-factor sign-in is on', async () => {
    const member = await newMember();
    const { app } = await turnOnTwoFactor(member.visitor);
    const post = (body: unknown) =>
      member.visitor.raw('POST', '/v1/workspaces/{workspaceId}/exports', {
        params: { workspaceId: member.workspaceId },
        body,
      });

    const passwordOnly = await post({ password: PASSWORD });
    const wrongCode = await post({
      password: PASSWORD,
      secondFactor: { method: 'authenticator', code: app.staleCode() },
    });
    const complete = await post({
      password: PASSWORD,
      secondFactor: { method: 'authenticator', code: app.code() },
    });

    expect(passwordOnly.status).toBe(403);
    expect(wrongCode.status).toBe(403);
    expect(complete.status).toBe(202);
  });

  it('is prepared in the background, and notes itself in the Security log and by email', async () => {
    const member = await newMember();

    const asked = await requested(member);

    expect(asked.status).toBe('preparing');
    expect((await readyExport(member, asked.id)).status).toBe('ready');
    expect(await securityLogKinds(member.visitor)).toContain('full-export-made');
    const notice = await omniva.mail.waitForMessageTo(member.email, {
      subject: 'A full export of your Omniva data was made',
    });
    expect(notice.text).toContain('Firefox on Windows');
  });

  it('holds the JSON, a CSV for each Type, the original files and a README', async () => {
    const member = await newMember();
    const carId = await create(member, 'vehicle', 'Family car', {
      registrationExpiresOn: '2027-06-01',
    });
    await create(member, 'task', 'File the return', { dueOn: '2027-04-30' });
    const photo = await uploadedFile(member.visitor, member.workspaceId, {
      name: 'car.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: carId,
    });
    await scannedFile(member.visitor, member.workspaceId, photo.id);

    const zip = await zipOf(member);

    expect(Object.keys(zip)).toEqual(
      expect.arrayContaining([
        `${TOP}README.txt`,
        `${TOP}omniva-export.json`,
        `${TOP}csv/vehicle.csv`,
        `${TOP}csv/task.csv`,
        `${TOP}files/${carId}/car.png`,
      ]),
    );
    expect(text(zip, 'README.txt')).toContain('omniva-export.json');
    const document = documentOf(zip);
    expect(document.records.map(({ title }) => title)).toEqual(
      expect.arrayContaining(['Family car', 'File the return']),
    );
    expect(document.files).toEqual([
      expect.objectContaining({ id: photo.id, recordId: carId, path: `files/${carId}/car.png` }),
    ]);
    expect(Buffer.from(zip[`${TOP}files/${carId}/car.png`] ?? []).equals(PNG_BYTES)).toBe(true);
    const vehicles = text(zip, 'csv/vehicle.csv').split('\r\n');
    expect(vehicles[0]).toContain('registrationExpiresOn');
    expect(vehicles[1]).toContain('Family car');
    expect(vehicles[1]).toContain('2027-06-01');
  });

  it('is complete: archived records, Sensitive fields opened, links, custom Types and Captures', async () => {
    const member = await newMember();
    const { visitor, workspaceId } = member;
    const carId = await create(member, 'vehicle', 'Sold car');
    await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId, recordId: carId } },
    });
    const passportId = await create(member, 'passport', 'My passport', {
      documentNumber: 'X1234567',
      issuingCountry: 'Norway',
    });
    const taskId = await create(member, 'task', 'Renew it');
    const linked = await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: taskId } },
      body: { toRecordId: passportId, relationship: 'related_to' },
    });
    expect(linked.response.status).toBe(201);
    const { data: customType } = await visitor.api.POST('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId } },
      body: {
        name: 'Wine bottle',
        block: 'item',
        homeModule: 'general',
        fields: [{ label: 'Vintage', kind: 'text' }],
      },
    });
    await visitor.raw('POST', '/v1/workspaces/{workspaceId}/captures', {
      params: { workspaceId },
      body: { text: 'Call the landlord about the boiler' },
    });

    const document = documentOf(await zipOf(member));

    expect(document.records.find(({ id }) => id === carId)).toMatchObject({ isArchived: true });
    expect(document.records.find(({ id }) => id === passportId)?.fields).toMatchObject({
      documentNumber: 'X1234567',
    });
    expect(document.links).toEqual([
      expect.objectContaining({ fromRecordId: taskId, toRecordId: passportId }),
    ]);
    expect(document.customTypes.map(({ key }) => key)).toContain(customType?.key);
    expect(document.captures.map(({ text: captured }) => captured)).toContain(
      'Call the landlord about the boiler',
    );
  });

  it('carries nothing of another workspace, and no derived data', async () => {
    const mine = await newMember();
    const theirs = await newMember();
    await create(mine, 'vehicle', 'My car', { registrationExpiresOn: '2027-06-01' });
    await create(theirs, 'vehicle', 'Their car');

    const zip = await zipOf(mine);

    const everything = Object.values(zip)
      .map((bytes) => new TextDecoder().decode(bytes))
      .join('\n');
    expect(everything).not.toContain('Their car');
    expect(Object.keys(documentOf(zip))).not.toContain('keyDates');
  });

  it('keeps a spreadsheet from running a title that starts like a formula', async () => {
    const member = await newMember();
    await create(member, 'task', '=HYPERLINK("http://example.test","click")');

    const zip = await zipOf(member);

    expect(text(zip, 'csv/task.csv')).toContain(`"'=HYPERLINK(""http://example.test"",""click"")"`);
    expect(documentOf(zip).records.map(({ title }) => title)).toContain(
      '=HYPERLINK("http://example.test","click")',
    );
  });

  it('gives a download link that works for a few minutes, only with the owner’s session', async () => {
    const member = await newMember();
    const { id } = await requested(member);
    await readyExport(member, id);
    const { data: link } = await member.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
      { params: { path: { workspaceId: member.workspaceId, exportId: id } } },
    );

    const withoutSession = await omniva.visitor().follow(link?.url ?? '');
    const withSession = await member.visitor.follow(link?.url ?? '');
    omniva.clock.setTo(new Date(HARNESS_START.getTime() + 6 * MS_PER_MINUTE));
    const afterItExpired = await member.visitor.follow(link?.url ?? '');

    expect(withoutSession.status).toBe(401);
    expect(withSession.status).toBe(200);
    expect(withSession.headers.get('content-type')).toBe('application/zip');
    expect(afterItExpired.status).toBe(403);
  });

  it('cannot be downloaded while it is being prepared', async () => {
    const member = await newMember();
    await omniva.stopWorker();
    try {
      const { id } = await requested(member);

      const response = await member.visitor.raw(
        'GET',
        '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
        { params: { workspaceId: member.workspaceId, exportId: id } },
      );

      expect(response.status).toBe(409);
    } finally {
      await omniva.startWorker();
    }
  });

  it('is said to have failed once it has been unfinished for an hour', async () => {
    const member = await newMember();
    await omniva.stopWorker();
    try {
      const { id } = await requested(member);
      omniva.clock.setTo(new Date(HARNESS_START.getTime() + 61 * MS_PER_MINUTE));

      expect((await exportOf(member, id)).status).toBe('failed');
    } finally {
      await omniva.startWorker();
    }
  });

  it('expires after a day: the link is refused at once, and the sweep removes the ZIP', async () => {
    const member = await newMember();
    const { id } = await requested(member);
    const ready = await readyExport(member, id);
    expect(ready.expiresAt).toBe(
      new Date(HARNESS_START.getTime() + 24 * MS_PER_HOUR).toISOString(),
    );
    const objectKey = await withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{ key: string }>(
        'SELECT object_key AS key FROM full_export WHERE id = $1',
        [id],
      );
      return rows[0]?.key ?? '';
    });
    const stored = async () => {
      try {
        for await (const _chunk of await omniva.fileStorage().read(objectKey)) break;
        return true;
      } catch {
        return false;
      }
    };
    expect(await stored()).toBe(true);

    omniva.clock.setTo(new Date(HARNESS_START.getTime() + 24 * MS_PER_HOUR + MS_PER_MINUTE));

    expect((await exportOf(member, id)).status).toBe('expired');
    const response = await member.visitor.raw(
      'GET',
      '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
      { params: { workspaceId: member.workspaceId, exportId: id } },
    );
    expect(response.status).toBe(410);
    await omniva.fullExportsSwept();
    expect(await stored()).toBe(false);
  });

  it('keeps a file named to climb out of its folder inside the ZIP', async () => {
    const member = await newMember();
    const carId = await create(member, 'vehicle', 'Family car');
    for (const name of ['../../evil.png', '..', 'a\b.png']) {
      const file = await uploadedFile(member.visitor, member.workspaceId, {
        name,
        mediaType: 'image/png',
        bytes: PNG_BYTES,
        recordId: carId,
      });
      await scannedFile(member.visitor, member.workspaceId, file.id);
    }

    const zip = await zipOf(member);

    const paths = Object.keys(zip);
    expect(paths.every((path) => path.startsWith(TOP))).toBe(true);
    expect(paths.some((path) => path.split('/').includes('..'))).toBe(false);
    expect(paths.filter((path) => path.startsWith(`${TOP}files/${carId}/`))).toHaveLength(3);
  });

  it('is a new ZIP of what is there each time, so a record put right is right in the next', async () => {
    const member = await newMember();
    const taskId = await create(member, 'task', 'Old name');
    expect(documentOf(await zipOf(member)).records.map(({ title }) => title)).toContain('Old name');
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId: taskId } },
      body: { title: 'New name' },
    });

    const titles = documentOf(await zipOf(member)).records.map(({ title }) => title);

    expect(titles).toContain('New name');
    expect(titles).not.toContain('Old name');
  });
});
