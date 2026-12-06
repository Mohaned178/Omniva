import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RecordedProductEvent } from '@omniva/domain-rules';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PNG_BYTES, uploadedFile } from './support/files.js';
import { currentSessionOf, PASSWORD, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const DAY_MS = 86_400_000;
/** Words only a user wrote, to look for where no content may go. */
const CONTENT = 'Grandmother Xylophone';

/**
 * Content-free, first-party Product events for the M8 success criteria (spec, Measurement): what
 * the measurement report reads, and nothing anyone wrote.
 */
describe('measurement', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  beforeEach(() => {
    omniva.clock.setTo(HARNESS_START);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  interface MeasuredUser {
    readonly visitor: Visitor;
    readonly userId: string;
    readonly workspaceId: string;
    readonly meId: string;
  }

  async function newUser(): Promise<MeasuredUser> {
    const visitor = await signedInUser(omniva);
    const { user, personalWorkspace } = await currentSessionOf(visitor);
    return {
      visitor,
      userId: user.id,
      workspaceId: personalWorkspace.id,
      meId: personalWorkspace.mePersonId,
    };
  }

  async function eventsOf(userId: string): Promise<readonly RecordedProductEvent[]> {
    return (await omniva.measuredEvents()).filter((event) => event.userId === userId);
  }

  async function namesOf(userId: string) {
    return (await eventsOf(userId)).map(({ name }) => name);
  }

  async function newRecord(
    { visitor, workspaceId }: MeasuredUser,
    typeKey: string,
    fields: Record<string, string> = {},
  ): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title: CONTENT, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data.id;
  }

  it('notes a sign-up, by the new user', async () => {
    const { userId } = await newUser();

    expect(await eventsOf(userId)).toContainEqual(
      expect.objectContaining({ name: 'signed-up', occurredAt: HARNESS_START }),
    );
  });

  it('notes each record a user adds, and a reminder set when it has a dated, reminded Key date', async () => {
    const user = await newUser();
    const noted = await newRecord(user, 'document');
    const car = await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-09-01' });

    const events = await eventsOf(user.userId);

    expect(events).toContainEqual(
      expect.objectContaining({ name: 'record-added', recordId: noted }),
    );
    expect(events).toContainEqual(expect.objectContaining({ name: 'record-added', recordId: car }));
    expect(events.filter(({ name }) => name === 'reminder-set')).toEqual([
      expect.objectContaining({ recordId: car }),
    ]);
  });

  it('notes a reminder set once per record, however often the record changes', async () => {
    const user = await newUser();
    const car = await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-09-01' });
    await user.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: user.workspaceId, recordId: car } },
      body: { fields: { registrationExpiresOn: '2027-10-01' } },
    });

    expect((await namesOf(user.userId)).filter((name) => name === 'reminder-set')).toHaveLength(1);
  });

  it('notes a link added and removed, with the records at both ends', async () => {
    const user = await newUser();
    const car = await newRecord(user, 'vehicle');
    const { data: link } = await user.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      {
        params: { path: { workspaceId: user.workspaceId, recordId: car } },
        body: { toRecordId: user.meId, relationship: 'related_to' },
      },
    );
    if (!link) throw new Error('The link was not made');
    await user.visitor.api.DELETE(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links/{linkId}',
      {
        params: { path: { workspaceId: user.workspaceId, recordId: car, linkId: link.id } },
      },
    );

    const linkEvents = (await eventsOf(user.userId)).filter(({ name }) => name.startsWith('link-'));

    expect(linkEvents).toHaveLength(2);
    expect(linkEvents).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'link-added', recordId: car, otherRecordId: user.meId }),
        expect.objectContaining({ name: 'link-removed', recordId: car, otherRecordId: user.meId }),
      ]),
    );
  });

  it('forgets every event about a record when the user deletes it, its links included', async () => {
    const user = await newUser();
    const car = await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-09-01' });
    const { data: link } = await user.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      {
        params: { path: { workspaceId: user.workspaceId, recordId: car } },
        body: { toRecordId: user.meId, relationship: 'related_to' },
      },
    );
    if (!link) throw new Error('The link was not made');
    await user.visitor.raw('POST', '/v1/workspaces/{workspaceId}/records/{recordId}/deletion', {
      params: { workspaceId: user.workspaceId, recordId: car },
      body: { shownLinkIds: [link.id] },
    });

    const aboutTheCar = (await eventsOf(user.userId)).filter(
      ({ recordId, otherRecordId }) => recordId === car || otherRecordId === car,
    );
    expect(aboutTheCar).toEqual([]);
    expect(await namesOf(user.userId)).toContain('signed-up');
  });

  it('notes a save when a reminder that came is handled before its date, and not after', async () => {
    const user = await newUser();
    const car = await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-03-06' });
    const van = await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-03-06' });
    await omniva.recordChangesPassedOn();
    await omniva.remindersChecked();
    const handle = (recordId: string) =>
      user.visitor.api.PUT(
        '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
        {
          params: {
            path: { workspaceId: user.workspaceId, recordId, fieldKey: 'registrationExpiresOn' },
          },
          body: { date: '2027-03-06', status: 'handled' },
        },
      );

    await handle(car);
    omniva.clock.advanceBy(6 * DAY_MS);
    await handle(van);

    expect((await eventsOf(user.userId)).filter(({ name }) => name === 'save')).toEqual([
      expect.objectContaining({ recordId: car }),
    ]);
  });

  it('notes each capture with the channel it came by', async () => {
    const user = await newUser();
    await user.visitor.raw('POST', '/v1/workspaces/{workspaceId}/captures', {
      params: { workspaceId: user.workspaceId },
      body: { text: CONTENT },
    });

    expect(await eventsOf(user.userId)).toContainEqual(
      expect.objectContaining({ name: 'capture-added', detail: 'app' }),
    );
  });

  it('notes a file uploaded to an identity document, and not to anything else', async () => {
    const user = await newUser();
    const passport = await newRecord(user, 'passport');
    const car = await newRecord(user, 'vehicle');
    await uploadedFile(user.visitor, user.workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: passport,
    });
    await uploadedFile(user.visitor, user.workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: car,
    });

    expect(
      (await eventsOf(user.userId)).filter(({ name }) => name === 'identity-document-uploaded'),
    ).toHaveLength(1);
  });

  it('notes a user active once in each calendar month they use Omniva', async () => {
    const user = await newUser();
    await currentSessionOf(user.visitor);
    await currentSessionOf(user.visitor);
    omniva.clock.setTo(new Date('2027-04-02T09:00:00.000Z'));
    await currentSessionOf(user.visitor);

    const active = (await eventsOf(user.userId)).filter(({ name }) => name === 'active-in-month');

    expect(active.map(({ occurredAt }) => occurredAt.toISOString().slice(0, 7))).toEqual([
      '2027-03',
      '2027-04',
    ]);
  });

  it('takes the First session events the web app reports, and the Starting point on no one', async () => {
    const user = await newUser();
    const report = (body: object) => user.visitor.raw('POST', '/v1/product-events', { body });

    expect((await report({ name: 'first-session-started' })).status).toBe(204);
    expect((await report({ name: 'starting-point-chosen', startingPoint: 'trip' })).status).toBe(
      204,
    );
    expect((await report({ name: 'first-session-ended' })).status).toBe(204);

    expect(await namesOf(user.userId)).toEqual(
      expect.arrayContaining(['first-session-started', 'first-session-ended']),
    );
    expect(await namesOf(user.userId)).not.toContain('starting-point-chosen');
    expect(await omniva.measuredEvents()).toContainEqual(
      expect.objectContaining({ name: 'starting-point-chosen', userId: null, detail: 'trip' }),
    );
  });

  it('refuses a reported event it does not know, one with words of its own, and one from no one', async () => {
    const user = await newUser();

    const unknown = await user.visitor.raw('POST', '/v1/product-events', {
      body: { name: 'record-added' },
    });
    const withWords = await user.visitor.raw('POST', '/v1/product-events', {
      body: { name: 'first-session-started', note: CONTENT },
    });
    const signedOut = await omniva
      .visitor()
      .raw('POST', '/v1/product-events', { body: { name: 'first-session-started' } });

    expect(unknown.status).toBe(400);
    expect(withWords.status).toBe(400);
    expect(signedOut.status).toBe(401);
  });

  it('keeps nothing a user wrote in any event', async () => {
    const user = await newUser();
    await newRecord(user, 'vehicle', { registrationExpiresOn: '2027-09-01' });

    expect(JSON.stringify(await omniva.measuredEvents())).not.toContain(CONTENT);
  });

  it('lets the application add events but never read them back', async () => {
    const user = await newUser();
    await newRecord(user, 'document');

    const seen = await omniva
      .scopedDatabase()
      .$scopedTransaction({ userId: user.userId, workspaceId: user.workspaceId }, (tx) =>
        tx.productEvent.count(),
      );

    expect(seen).toBe(0);
  });

  it('deletes a user’s events with their account', async () => {
    const user = await newUser();
    await newRecord(user, 'document');
    await user.visitor.raw('POST', '/v1/user/deletion', { body: { password: PASSWORD } });

    expect(await eventsOf(user.userId)).toEqual([]);
  });
});
