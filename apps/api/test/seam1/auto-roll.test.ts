import type { components } from '@omniva/api-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CaughtMessage } from './support/mail-catcher.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
}

type NewRecord = components['schemas']['CreateRecordRequest'];

/** Auto-renewing commitments roll their renewal forward, visibly and undoably (spec D55). */
describe('Auto-roll', () => {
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
    return { visitor, email: session.user.email, workspaceId: session.personalWorkspace.id };
  }

  async function subscribe(
    { visitor, workspaceId }: Member,
    renewsOn: string,
    extra: Partial<NewRecord> = {},
  ): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey: 'stand_in_subscription',
        title: 'Streaming',
        fields: { renewsOn },
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
        reminderRules: [],
        ...extra,
      },
    });
    if (!data) throw new Error('The subscription was not created');
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  async function renewalOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    return data?.fields.renewsOn;
  }

  async function historyOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId } } },
    );
    return data?.entries ?? [];
  }

  /** Sets the clock and lets the worker deal with what has passed, then with what follows. */
  async function itIsNow(instant: string): Promise<void> {
    omniva.clock.setTo(new Date(instant));
    await omniva.passedDatesChecked();
    await omniva.recordChangesPassedOn();
    await omniva.remindersChecked();
  }

  async function remindersTo({ email }: Member): Promise<readonly CaughtMessage[]> {
    return (await omniva.mail.messagesTo(email)).filter(({ subject }) =>
      subject.startsWith('Reminder:'),
    );
  }

  it('rolls an auto-renewing renewal on to its next occurrence the day after it, on the 31st again after a shorter month', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, '2027-03-31');

    await itIsNow('2027-03-31T23:59:00Z');
    const onTheDay = await renewalOf(member, recordId);
    await itIsNow('2027-04-01T00:01:00Z');
    const nextDay = await renewalOf(member, recordId);
    await itIsNow('2027-05-01T00:01:00Z');

    expect(onTheDay).toBe('2027-03-31');
    expect(nextDay).toBe('2027-04-30');
    expect(await renewalOf(member, recordId)).toBe('2027-05-31');
  });

  it('writes each roll to the record’s history as made by Omniva', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, '2027-03-15');

    await itIsNow('2027-03-16T08:00:00Z');

    const entries = await historyOf(member, recordId);
    expect(entries.map(({ action, actorUserId }) => ({ action, actorUserId }))).toEqual([
      { action: 'created', actorUserId: expect.any(String) as string },
      { action: 'rolled_forward', actorUserId: null },
    ]);
    expect(entries[1]).toMatchObject({
      occurredAt: '2027-03-16T08:00:00.000Z',
      automaticChangeId: expect.any(String) as string,
    });
  });

  it('rolls once for each renewal however often Omniva checks', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, '2027-03-15');

    await itIsNow('2027-03-16T08:00:00Z');
    await itIsNow('2027-03-16T08:01:00Z');
    await omniva.passedDatesChecked();

    expect(await renewalOf(member, recordId)).toBe('2027-04-15');
    const rolls = (await historyOf(member, recordId)).filter(
      ({ action }) => action === 'rolled_forward',
    );
    expect(rolls).toHaveLength(1);
  });

  it('rolls past every renewal missed while Omniva was away, in one change', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, '2027-03-15');

    await itIsNow('2027-06-20T08:00:00Z');

    expect(await renewalOf(member, recordId)).toBe('2027-07-15');
    const rolls = (await historyOf(member, recordId)).filter(
      ({ action }) => action === 'rolled_forward',
    );
    expect(rolls).toHaveLength(1);
  });

  it('rolls at midnight in the user’s own time zone', async () => {
    const member = await newMember();
    await member.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId: member.workspaceId } },
      body: { timeZone: 'Pacific/Kiritimati', quietHours: null },
    });
    const recordId = await subscribe(member, '2027-03-15');

    // 15 March, 23:59 in Kiritimati, fourteen hours ahead of UTC.
    await itIsNow('2027-03-15T09:59:00Z');
    const lastMinute = await renewalOf(member, recordId);
    await itIsNow('2027-03-15T10:00:00Z');

    expect(lastMinute).toBe('2027-03-15');
    expect(await renewalOf(member, recordId)).toBe('2027-04-15');
  });

  it('reminds of each renewal once, before it and before each one it rolls on to', async () => {
    const member = await newMember();
    await subscribe(member, '2027-03-31', {
      reminderRules: [{ keyDateField: 'renewsOn', daysBefore: 3 }],
    });

    for (const instant of [
      '2027-03-27T08:00:00Z',
      '2027-03-28T08:00:00Z',
      '2027-03-29T08:00:00Z',
      '2027-04-01T08:00:00Z',
      '2027-04-26T08:00:00Z',
      '2027-04-27T08:00:00Z',
      '2027-04-28T08:00:00Z',
      '2027-05-01T08:00:00Z',
      '2027-05-28T08:00:00Z',
      '2027-05-29T08:00:00Z',
    ]) {
      await itIsNow(instant);
    }

    await expect.poll(async () => (await remindersTo(member)).length, { timeout: 15_000 }).toBe(3);
    expect(await remindersTo(member)).toHaveLength(3);
  });

  describe('undoing a roll', () => {
    async function rolledSubscription(member: Member) {
      const recordId = await subscribe(member, '2027-03-15');
      await itIsNow('2027-03-16T08:00:00Z');
      const roll = (await historyOf(member, recordId)).find(
        ({ action }) => action === 'rolled_forward',
      );
      if (roll?.automaticChangeId == null) throw new Error('The renewal was not rolled');
      return { recordId, automaticChangeId: roll.automaticChangeId };
    }

    function undo({ visitor, workspaceId }: Member, automaticChangeId: string) {
      return visitor.api.POST(
        '/v1/workspaces/{workspaceId}/automatic-changes/{automaticChangeId}/undo',
        { params: { path: { workspaceId, automaticChangeId } } },
      );
    }

    it('puts the renewal back as it was, and notes the undo as the user’s', async () => {
      const member = await newMember();
      const { recordId, automaticChangeId } = await rolledSubscription(member);
      omniva.clock.setTo(new Date('2027-03-16T09:30:00Z'));

      const { data, response } = await undo(member, automaticChangeId);

      expect(response.status).toBe(200);
      expect(data?.fields.renewsOn).toBe('2027-03-15');
      const session = await currentSessionOf(member.visitor);
      expect((await historyOf(member, recordId)).at(-1)).toMatchObject({
        action: 'undone',
        actorUserId: session.user.id,
        occurredAt: '2027-03-16T09:30:00.000Z',
        automaticChangeId,
      });
    });

    it('does not roll that renewal again', async () => {
      const member = await newMember();
      const { recordId, automaticChangeId } = await rolledSubscription(member);
      await undo(member, automaticChangeId);
      await omniva.recordChangesPassedOn();

      await itIsNow('2027-03-17T08:00:00Z');
      await itIsNow('2027-04-20T08:00:00Z');

      expect(await renewalOf(member, recordId)).toBe('2027-03-15');
      const rolls = (await historyOf(member, recordId)).filter(
        ({ action }) => action === 'rolled_forward',
      );
      expect(rolls).toHaveLength(1);
    });

    it('rolls again from a new date the user gives it', async () => {
      const member = await newMember();
      const { recordId, automaticChangeId } = await rolledSubscription(member);
      await undo(member, automaticChangeId);
      await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId } },
        body: { fields: { renewsOn: '2027-03-20' } },
      });
      await omniva.recordChangesPassedOn();

      await itIsNow('2027-03-21T08:00:00Z');

      expect(await renewalOf(member, recordId)).toBe('2027-04-20');
    });

    it('refuses to undo a change twice', async () => {
      const member = await newMember();
      const { automaticChangeId } = await rolledSubscription(member);
      await undo(member, automaticChangeId);

      const again = await undo(member, automaticChangeId);

      expect(again.response.status).toBe(409);
      expect(again.error?.code).toBe('AUTOMATIC_CHANGE_UNDONE');
    });

    it('refuses to undo a roll once the user has given the renewal another date', async () => {
      const member = await newMember();
      const { recordId, automaticChangeId } = await rolledSubscription(member);
      await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId } },
        body: { fields: { renewsOn: '2027-04-18' } },
      });

      const attempt = await undo(member, automaticChangeId);

      expect(attempt.response.status).toBe(409);
      expect(attempt.error?.code).toBe('CHANGED_SINCE_AUTOMATIC_CHANGE');
      expect(await renewalOf(member, recordId)).toBe('2027-04-18');
    });

    it('offers the undo on the history entry only while it can still work', async () => {
      const member = await newMember();
      const { recordId, automaticChangeId } = await rolledSubscription(member);
      const roll = async () =>
        (await historyOf(member, recordId)).find(({ action }) => action === 'rolled_forward');
      expect((await roll())?.isUndoable).toBe(true);

      await undo(member, automaticChangeId);

      const entries = await historyOf(member, recordId);
      expect(entries.find(({ action }) => action === 'rolled_forward')?.isUndoable).toBe(false);
      expect(entries.find(({ action }) => action === 'undone')?.isUndoable).toBe(false);
    });

    it('stops offering the undo once the user has given the renewal another date', async () => {
      const member = await newMember();
      const { recordId } = await rolledSubscription(member);
      await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId } },
        body: { fields: { renewsOn: '2027-04-18' } },
      });

      const entries = await historyOf(member, recordId);

      expect(entries.find(({ action }) => action === 'rolled_forward')?.isUndoable).toBe(false);
    });

    it('finds no automatic change by an id that exists nowhere', async () => {
      const member = await newMember();

      const attempt = await undo(member, crypto.randomUUID());

      expect(attempt.response.status).toBe(404);
      expect(attempt.error?.code).toBe('AUTOMATIC_CHANGE_NOT_FOUND');
    });
  });

  it('leaves an archived subscription’s renewal alone until it is back in use', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, '2027-03-15');
    const path = { workspaceId: member.workspaceId, recordId };
    await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path },
    });

    await itIsNow('2027-03-20T08:00:00Z');
    const whileArchived = await renewalOf(member, recordId);
    await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/unarchive', {
      params: { path },
    });
    await itIsNow('2027-03-20T08:01:00Z');

    expect(whileArchived).toBe('2027-03-15');
    expect(await renewalOf(member, recordId)).toBe('2027-04-15');
  });
});
