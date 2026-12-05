import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PNG_BYTES, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const CAR_REGISTRATION_DAY = '2027-06-17';

/** Capture and the Inbox (spec F, stories 65–70; ADR 0005). */
describe('capture and the Inbox', () => {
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

  async function capture(body: Record<string, unknown>) {
    return me.raw('POST', '/v1/workspaces/{workspaceId}/captures', {
      params: { workspaceId },
      body,
    });
  }

  async function captured(body: Record<string, unknown>) {
    const response = await capture(body);
    if (response.status !== 201)
      throw new Error(`The capture was refused: ${String(response.status)}`);
    return (await response.json()) as {
      id: string;
      text: string | null;
      files: { id: string; name: string; recordId: string | null }[];
      hintRecord: { id: string; title: string; typeKey: string } | null;
      dateHint: string | null;
    };
  }

  async function inbox() {
    const response = await me.raw('GET', '/v1/workspaces/{workspaceId}/captures', {
      params: { workspaceId },
    });
    return ((await response.json()) as { captures: { id: string }[] }).captures;
  }

  async function newCar(title = 'Family car') {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title, fields: {} },
    });
    if (!data) throw new Error('The car was not created');
    return data.id;
  }

  async function sort(captureId: string, body: Record<string, unknown>) {
    return me.raw('POST', '/v1/workspaces/{workspaceId}/captures/{captureId}/sort', {
      params: { workspaceId, captureId },
      body,
    });
  }

  it('keeps a typed capture in the Inbox, newest first, until it is sorted', async () => {
    const first = await captured({ text: 'Dentist sent a letter about a new price list' });
    // The test clock stands still, so the second capture is made a moment later.
    omniva.clock.advanceBy(1000);
    const second = await captured({ text: 'Plumber: 07700 900123' });

    const waiting = await inbox();

    expect(waiting.map(({ id }) => id).slice(0, 2)).toEqual([second.id, first.id]);
    expect(first.text).toBe('Dentist sent a letter about a new price list');
  });

  it('asks for some text or a file, so an empty capture is refused', async () => {
    const response = await capture({});

    expect(response.status).toBe(400);
  });

  it('keeps a photo with the capture, not attached to any record', async () => {
    const photo = await uploadedFile(me, workspaceId, {
      name: 'receipt.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });

    const made = await captured({ fileIds: [photo.id] });

    expect(made.files).toMatchObject([{ id: photo.id, name: 'receipt.png', recordId: null }]);
    expect((await inbox()).map(({ id }) => id)).toContain(made.id);
  });

  it('takes a file only once, and only one nobody has attached', async () => {
    const car = await newCar();
    const attached = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: car,
    });
    const free = await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES });
    await captured({ fileIds: [free.id] });

    const ofAttached = await capture({ fileIds: [attached.id] });
    const ofTaken = await capture({ fileIds: [free.id] });

    expect(ofAttached.status).toBe(409);
    expect(ofTaken.status).toBe(409);
  });

  it('remembers the likely record and the date the user gave, and names the record', async () => {
    const car = await newCar('Likely car');

    const made = await captured({
      text: 'Garage quote',
      hintRecordId: car,
      dateHint: CAR_REGISTRATION_DAY,
    });
    const month = await captured({ text: 'Holiday booking', dateHint: '2027-08' });

    expect(made.hintRecord).toEqual({ id: car, title: 'Likely car', typeKey: 'vehicle' });
    expect(made.dateHint).toBe(CAR_REGISTRATION_DAY);
    expect(month.dateHint).toBe('2027-08');
    expect(month.hintRecord).toBeNull();
  });

  it('refuses a likely record that is not in the workspace, and a date that is neither day nor month', async () => {
    const unknownRecord = await capture({
      text: 'Garage quote',
      hintRecordId: '3f1c0b0e-5a3d-4c61-9d57-1e8f4f1e9a11',
    });
    const badDate = await capture({ text: 'Garage quote', dateHint: 'next March' });

    expect(unknownRecord.status).toBe(404);
    expect(badDate.status).toBe(400);
  });

  it('makes no record, reminder or calendar entry from a capture, whatever dates it hints at', async () => {
    const before = await recordsAndDates();

    await captured({
      text: 'MOT due',
      dateHint: CAR_REGISTRATION_DAY,
      hintRecordId: await newCar(),
    });
    const after = await recordsAndDates();

    // The only difference is the car made to be the likely record.
    expect(after.recordCount).toBe(before.recordCount + 1);
    expect(after.calendar).toEqual([]);
    expect(after.attention).toEqual(before.attention);
    expect(after.links).toEqual([]);
  });

  async function recordsAndDates() {
    const { data: records } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
    });
    const { data: calendar } = await me.api.GET('/v1/workspaces/{workspaceId}/calendar', {
      params: { path: { workspaceId }, query: { from: '2027-01-01', to: '2027-12-31' } },
    });
    const { data: attention } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/key-dates/attention',
      {
        params: { path: { workspaceId } },
      },
    );
    const carId = records?.records.find(({ typeKey }) => typeKey === 'vehicle')?.id;
    const links = carId
      ? ((
          await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
            params: { path: { workspaceId, recordId: carId } },
          })
        ).data?.links ?? [])
      : [];
    return {
      recordCount: records?.records.length ?? 0,
      calendar: calendar?.entries ?? [],
      attention,
      links,
    };
  }

  it('sorts a capture into a record of the chosen Type, taking its files and linking the likely record', async () => {
    const car = await newCar('Sorted-to car');
    const photo = await uploadedFile(me, workspaceId, {
      name: 'policy.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    const made = await captured({
      text: 'Car insurance schedule',
      fileIds: [photo.id],
      hintRecordId: car,
    });

    const response = await sort(made.id, {
      typeKey: 'insurance_policy',
      title: 'Car insurance',
      fields: {},
    });
    const record = (await response.json()) as { id: string; title: string; typeKey: string };

    expect(response.status).toBe(201);
    expect(record).toMatchObject({ title: 'Car insurance', typeKey: 'insurance_policy' });
    expect((await inbox()).map(({ id }) => id)).not.toContain(made.id);
    const { data: files } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/files',
      { params: { path: { workspaceId, recordId: record.id } } },
    );
    expect(files?.files.map(({ id }) => id)).toEqual([photo.id]);
    const { data: links } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      { params: { path: { workspaceId, recordId: record.id } } },
    );
    expect(links?.links).toMatchObject([
      { relationship: 'related_to', record: { id: car, title: 'Sorted-to car' } },
    ]);
    const { data: history } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId: record.id } } },
    );
    expect(history?.entries.map(({ action }) => action)).toEqual([
      'created',
      'file_attached',
      'linked',
    ]);
  });

  it('sorts a capture once: sorting it again makes no second record', async () => {
    const made = await captured({ text: 'Gym membership' });
    const body = { typeKey: 'vehicle', title: 'Gym', fields: {} };

    const first = await sort(made.id, body);
    const second = await sort(made.id, body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
    });
    expect(data?.records.filter(({ title }) => title === 'Gym')).toHaveLength(1);
  });

  it('keeps a capture in the Inbox when sorting it fails', async () => {
    const made = await captured({ text: 'Something odd' });

    const unknownType = await sort(made.id, { typeKey: 'no_such_type', title: 'x', fields: {} });

    expect(unknownType.status).toBe(400);
    expect((await inbox()).map(({ id }) => id)).toContain(made.id);
  });

  it('sorts a capture that gave no likely record without making any link', async () => {
    const made = await captured({ text: 'No hints at all' });

    const response = await sort(made.id, { typeKey: 'vehicle', title: 'Hintless', fields: {} });
    const record = (await response.json()) as { id: string };

    expect(response.status).toBe(201);
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: record.id } },
    });
    expect(data?.links).toEqual([]);
  });
});
