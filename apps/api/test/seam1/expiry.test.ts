import type { components } from '@omniva/api-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly userId: string;
  readonly workspaceId: string;
}

type NewRecord = components['schemas']['CreateRecordRequest'];

/**
 * Renewals that need the user's action make the record expired until a new date is entered,
 * so Omniva never pretends something was renewed (spec D56).
 */
describe('Expiry', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, userId: session.user.id, workspaceId: session.personalWorkspace.id };
  }

  async function create({ visitor, workspaceId }: Member, body: NewRecord): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { reminderRules: [], ...body },
    });
    if (!data) throw new Error('The record was not created');
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  const passport = (expiresOn: string): NewRecord => ({
    typeKey: 'stand_in_passport',
    title: 'Passport',
    fields: { expiresOn },
  });

  const membership = (renewsOn: string, recurrence?: NewRecord['recurrence']): NewRecord => ({
    typeKey: 'stand_in_subscription',
    title: 'Climbing club',
    fields: { renewsOn },
    ...(recurrence !== undefined && { recurrence }),
  });

  async function recordOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    if (!data) throw new Error('The record was not found');
    return data;
  }

  async function historyOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId } } },
    );
    return data?.entries ?? [];
  }

  async function itIsNow(instant: string): Promise<void> {
    omniva.clock.setTo(new Date(instant));
    await omniva.passedDatesChecked();
    await omniva.recordChangesPassedOn();
  }

  function change(
    { visitor, workspaceId }: Member,
    recordId: string,
    fields: Record<string, string>,
  ) {
    return visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
      body: { fields },
    });
  }

  function undo({ visitor, workspaceId }: Member, automaticChangeId: string) {
    return visitor.api.POST(
      '/v1/workspaces/{workspaceId}/automatic-changes/{automaticChangeId}/undo',
      { params: { path: { workspaceId, automaticChangeId } } },
    );
  }

  async function expiryOf(member: Member, recordId: string): Promise<string> {
    const expiry = (await historyOf(member, recordId)).find(({ action }) => action === 'expired');
    if (expiry?.automaticChangeId == null) throw new Error('The record did not expire');
    return expiry.automaticChangeId;
  }

  it('expires a commitment that needs the user to renew it, the day after its renewal, as Omniva', async () => {
    const member = await newMember();
    const recordId = await create(
      member,
      membership('2027-03-15', { rule: 'FREQ=YEARLY', isAutoRenewing: false }),
    );

    await itIsNow('2027-03-15T23:00:00Z');
    const onTheDay = await recordOf(member, recordId);
    await itIsNow('2027-03-16T00:30:00Z');
    const after = await recordOf(member, recordId);

    expect(onTheDay.lifecycleState).toBe('active');
    expect(after.lifecycleState).toBe('expired');
    expect(after.fields.renewsOn).toBe('2027-03-15');
    expect((await historyOf(member, recordId)).at(-1)).toMatchObject({
      action: 'expired',
      actorUserId: null,
      occurredAt: '2027-03-16T00:30:00.000Z',
      automaticChangeId: expect.any(String) as string,
    });
  });

  it('expires a commitment whose cycle it was never told, rather than guess it renewed', async () => {
    const member = await newMember();
    const recordId = await create(member, membership('2027-03-15'));

    await itIsNow('2027-03-16T08:00:00Z');

    expect((await recordOf(member, recordId)).lifecycleState).toBe('expired');
  });

  it('expires a passport the day after its expiry, and moves its date nowhere', async () => {
    const member = await newMember();
    const recordId = await create(member, passport('2027-03-10'));

    await itIsNow('2027-03-11T08:00:00Z');

    const expired = await recordOf(member, recordId);
    expect(expired.lifecycleState).toBe('expired');
    expect(expired.fields.expiresOn).toBe('2027-03-10');
  });

  it('expires a month-only expiry only once its whole month has passed', async () => {
    const member = await newMember();
    const recordId = await create(member, passport('2027-03'));

    await itIsNow('2027-03-31T20:00:00Z');
    const lastDay = await recordOf(member, recordId);
    await itIsNow('2027-04-01T08:00:00Z');

    expect(lastDay.lifecycleState).toBe('valid');
    expect((await recordOf(member, recordId)).lifecycleState).toBe('expired');
  });

  it('expires a record once however often Omniva checks', async () => {
    const member = await newMember();
    const recordId = await create(member, passport('2027-03-10'));

    await itIsNow('2027-03-11T08:00:00Z');
    await itIsNow('2027-03-12T08:00:00Z');
    await omniva.passedDatesChecked();

    const expiries = (await historyOf(member, recordId)).filter(
      ({ action }) => action === 'expired',
    );
    expect(expiries).toHaveLength(1);
  });

  it('brings an expired record back into use once the user enters the new date', async () => {
    const member = await newMember();
    const document = await create(member, passport('2027-03-10'));
    const commitment = await create(
      member,
      membership('2027-03-15', { rule: 'FREQ=YEARLY', isAutoRenewing: false }),
    );
    await itIsNow('2027-03-20T08:00:00Z');

    const renewedDocument = await change(member, document, { expiresOn: '2037-03-10' });
    const renewedCommitment = await change(member, commitment, { renewsOn: '2028-03-15' });
    await omniva.recordChangesPassedOn();
    await itIsNow('2027-03-21T08:00:00Z');

    expect(renewedDocument.data?.lifecycleState).toBe('valid');
    expect(renewedCommitment.data?.lifecycleState).toBe('active');
    expect((await recordOf(member, document)).lifecycleState).toBe('valid');
    expect((await recordOf(member, commitment)).lifecycleState).toBe('active');
  });

  it('leaves an expired record expired through changes that do not give it a new date', async () => {
    const member = await newMember();
    const recordId = await create(member, passport('2027-03-10'));
    await itIsNow('2027-03-11T08:00:00Z');

    const { data } = await change(member, recordId, {
      expiresOn: '2027-03-10',
      issuedOn: '2017-03-10',
    });

    expect(data?.lifecycleState).toBe('expired');
  });

  it('expires a renewed record again once its new date passes', async () => {
    const member = await newMember();
    const recordId = await create(member, passport('2027-03-10'));
    await itIsNow('2027-03-11T08:00:00Z');
    await change(member, recordId, { expiresOn: '2027-03-20' });
    await omniva.recordChangesPassedOn();

    await itIsNow('2027-03-21T08:00:00Z');

    expect((await recordOf(member, recordId)).lifecycleState).toBe('expired');
    const expiries = (await historyOf(member, recordId)).filter(
      ({ action }) => action === 'expired',
    );
    expect(expiries).toHaveLength(2);
  });

  describe('a record saved with a date already past', () => {
    it('is expired at once when created, as Omniva’s own change, without waiting for the worker', async () => {
      const member = await newMember();
      omniva.clock.setTo(new Date('2027-03-11T08:00:00Z'));

      const recordId = await create(member, passport('2027-03-10'));

      expect((await recordOf(member, recordId)).lifecycleState).toBe('expired');
    });

    it('is expired at once when edited to a date already past', async () => {
      const member = await newMember();
      omniva.clock.setTo(new Date('2027-03-11T08:00:00Z'));
      const recordId = await create(member, passport('2037-03-10'));

      await change(member, recordId, { expiresOn: '2027-03-10' });

      expect((await recordOf(member, recordId)).lifecycleState).toBe('expired');
    });

    it('stays valid when its date is today or later', async () => {
      const member = await newMember();
      omniva.clock.setTo(new Date('2027-03-11T08:00:00Z'));

      const recordId = await create(member, passport('2027-03-11'));

      expect((await recordOf(member, recordId)).lifecycleState).toBe('valid');
    });
  });

  describe('undoing an expiry', () => {
    it('puts the record back as it was, as the user’s change, and Omniva does not expire it again for that date', async () => {
      const member = await newMember();
      const recordId = await create(member, passport('2027-03-10'));
      await itIsNow('2027-03-11T08:00:00Z');
      const automaticChangeId = await expiryOf(member, recordId);

      const { data, response } = await undo(member, automaticChangeId);
      await omniva.recordChangesPassedOn();
      await itIsNow('2027-03-12T08:00:00Z');

      expect(response.status).toBe(200);
      expect(data?.lifecycleState).toBe('valid');
      expect((await recordOf(member, recordId)).lifecycleState).toBe('valid');
      expect((await historyOf(member, recordId)).at(-1)).toMatchObject({
        action: 'undone',
        actorUserId: member.userId,
        automaticChangeId,
      });
    });

    it('offers the undo on the history entry only while the record is still expired', async () => {
      const member = await newMember();
      const recordId = await create(member, passport('2027-03-10'));
      await itIsNow('2027-03-11T08:00:00Z');
      await expiryOf(member, recordId);
      const expired = async () =>
        (await historyOf(member, recordId)).find(({ action }) => action === 'expired');
      expect((await expired())?.isUndoable).toBe(true);

      await change(member, recordId, { expiresOn: '2037-03-10' });
      expect((await expired())?.isUndoable).toBe(false);

      omniva.clock.setTo(HARNESS_START);
      const other = await create(member, passport('2027-03-10'));
      await itIsNow('2027-03-12T08:00:00Z');
      await undo(member, await expiryOf(member, other));
      const entries = await historyOf(member, other);
      expect(entries.find(({ action }) => action === 'expired')?.isUndoable).toBe(false);
    });

    it('refuses to undo an expiry once the user has entered a new date', async () => {
      const member = await newMember();
      const recordId = await create(member, passport('2027-03-10'));
      await itIsNow('2027-03-11T08:00:00Z');
      const automaticChangeId = await expiryOf(member, recordId);
      await change(member, recordId, { expiresOn: '2037-03-10' });

      const attempt = await undo(member, automaticChangeId);

      expect(attempt.response.status).toBe(409);
      expect(attempt.error?.code).toBe('CHANGED_SINCE_AUTOMATIC_CHANGE');
    });
  });
});
