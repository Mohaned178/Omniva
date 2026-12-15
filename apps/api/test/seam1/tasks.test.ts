import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { sharedWorkspaceWith } from './support/shared-workspace.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DELIVERY_TIMEOUT_MS = 15_000;
const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
}

/** Tasks on any record: due dates, recurrence, reminders and done (spec H115–H116; ticket 21). */
describe('Tasks', () => {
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
    return { visitor, email: session.user.email, workspaceId: session.personalWorkspace.id };
  }

  async function create(
    { visitor, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string> = {},
    recurrence?: { readonly rule: string },
  ): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields, ...(recurrence !== undefined && { recurrence }) },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  async function markDone({ visitor, workspaceId }: Member, recordId: string) {
    const result = await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/done', {
      params: { path: { workspaceId, recordId } },
    });
    await omniva.recordChangesPassedOn();
    return result;
  }

  async function reopen({ visitor, workspaceId }: Member, recordId: string) {
    const result = await visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/reopen',
      { params: { path: { workspaceId, recordId } } },
    );
    await omniva.recordChangesPassedOn();
    return result;
  }

  async function recordOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    if (!data) throw new Error('The record was not returned');
    return data;
  }

  async function attentionOf({ visitor, workspaceId }: Member) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('The attention list was not returned');
    return data;
  }

  async function overdueTaskIds({ visitor, workspaceId }: Member): Promise<string[]> {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/overview', {
      params: { path: { workspaceId } },
    });
    return (data?.attention.overdueTasks ?? []).map(({ recordId }) => recordId);
  }

  async function calendarRecordIds({ visitor, workspaceId }: Member): Promise<string[]> {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/calendar', {
      params: { path: { workspaceId }, query: { from: '2027-03-01', to: '2027-03-31' } },
    });
    return (data?.entries ?? []).map(({ recordId }) => recordId);
  }

  async function daysPass(days: number): Promise<void> {
    for (let day = 0; day < days; day += 1) {
      omniva.clock.advanceBy(DAY_MS);
      await omniva.remindersChecked();
    }
  }

  async function remindersTo({ email }: Member) {
    return (await omniva.mail.messagesTo(email)).filter(({ subject }) =>
      subject.startsWith('Reminder:'),
    );
  }

  describe('attaching to a record', () => {
    it('attaches a task to a car it maintains and to a plan it is related to, seen from both sides', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');
      const trip = await create(member, 'trip', 'Summer trip');
      const task = await create(member, 'task', 'Service the car');
      const link = (toRecordId: string, relationship: 'maintains' | 'related_to') =>
        member.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
          params: { path: { workspaceId: member.workspaceId, recordId: task } },
          body: { toRecordId, relationship },
        });

      expect((await link(car, 'maintains')).response.status).toBe(201);
      expect((await link(trip, 'related_to')).response.status).toBe(201);

      const linksOf = async (recordId: string) =>
        (
          await member.visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
            params: { path: { workspaceId: member.workspaceId, recordId } },
          })
        ).data?.links ?? [];
      expect((await linksOf(task)).map(({ relationship }) => relationship).sort()).toEqual([
        'maintains',
        'related_to',
      ]);
      expect(await linksOf(car)).toEqual([
        expect.objectContaining({ relationship: 'maintains', direction: 'incoming' }),
      ]);
    });
  });

  describe('due dates and reminders', () => {
    it('reminds once, the day before the due date, by default', async () => {
      const member = await newMember();
      await create(member, 'task', 'Book the MOT', { dueOn: '2027-03-03' });

      expect(await remindersTo(member)).toEqual([]);
      await daysPass(1);

      const reminder = await omniva.mail.waitForMessageTo(member.email, {
        subject: 'Reminder:',
        timeoutMs: DELIVERY_TIMEOUT_MS,
      });
      expect(reminder.subject).toBe('Reminder: Book the MOT');
      await daysPass(5);
      expect(await remindersTo(member)).toHaveLength(1);
    });

    it('lists a task that falls due soon on the attention list as a Key date', async () => {
      const member = await newMember();
      const task = await create(member, 'task', 'Renew the licence', { dueOn: '2027-03-05' });

      expect((await attentionOf(member)).upcoming).toEqual([
        expect.objectContaining({ recordId: task, fieldKey: 'dueOn', date: '2027-03-05' }),
      ]);
    });
  });

  describe('marking a task done', () => {
    it('moves an open task to done, and back to open when it is reopened', async () => {
      const member = await newMember();
      const task = await create(member, 'task', 'Water the plants', { dueOn: '2027-03-10' });
      expect((await recordOf(member, task)).lifecycleState).toBe('open');

      const done = await markDone(member, task);
      expect(done.response.status).toBe(200);
      expect(done.data?.lifecycleState).toBe('done');
      expect((await reopen(member, task)).data?.lifecycleState).toBe('open');
    });

    it('takes a done task off the attention list, the Overview and the calendar, and back on when reopened', async () => {
      const member = await newMember();
      const task = await create(member, 'task', 'File the return', { dueOn: '2027-02-20' });
      const dueSoon = await create(member, 'task', 'Book the MOT', { dueOn: '2027-03-05' });
      expect(await overdueTaskIds(member)).toEqual([task]);
      expect((await attentionOf(member)).upcoming.map(({ recordId }) => recordId)).toContain(
        dueSoon,
      );

      expect(await calendarRecordIds(member)).toContain(dueSoon);

      await markDone(member, task);
      await markDone(member, dueSoon);

      expect(await calendarRecordIds(member)).not.toContain(dueSoon);
      expect(await overdueTaskIds(member)).toEqual([]);
      expect((await attentionOf(member)).upcoming).toEqual([]);

      await reopen(member, dueSoon);
      expect((await attentionOf(member)).upcoming.map(({ recordId }) => recordId)).toEqual([
        dueSoon,
      ]);
    });

    it('sends no reminder for a task that is done before it', async () => {
      const member = await newMember();
      const task = await create(member, 'task', 'Book the MOT', { dueOn: '2027-03-03' });

      await markDone(member, task);
      await daysPass(5);

      expect(await remindersTo(member)).toEqual([]);
    });

    it('notes the change in the task’s history, once however often it is asked for', async () => {
      const member = await newMember();
      const task = await create(member, 'task', 'Water the plants');

      await markDone(member, task);
      const again = await markDone(member, task);

      expect(again.response.status).toBe(200);
      const { data } = await member.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/history',
        { params: { path: { workspaceId: member.workspaceId, recordId: task } } },
      );
      expect(data?.entries.map(({ action }) => action)).toEqual(['created', 'updated']);
      expect(data?.entries[1]?.changes).toEqual([
        { field: 'lifecycleState', before: 'open', after: 'done' },
      ]);
    });

    it('refuses to mark a record that is not a task as done', async () => {
      const member = await newMember();
      const car = await create(member, 'vehicle', 'Family car');

      const { response, error } = await markDone(member, car);

      expect(response.status).toBe(409);
      expect(error).toMatchObject({ code: 'NOT_A_TASK' });
    });

    it('lets an editor but not a viewer mark a task done', async () => {
      const owner = await newMember();
      const viewer = await newMember();
      const viewerSession = await currentSessionOf(viewer.visitor);
      const ownerSession = await currentSessionOf(owner.visitor);
      const workspaceId = await sharedWorkspaceWith([
        { userId: ownerSession.user.id, role: 'editor' },
        { userId: viewerSession.user.id, role: 'viewer' },
      ]);
      const { data } = await owner.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: { typeKey: 'task', title: 'Shared chore', fields: {} },
      });
      if (!data) throw new Error('The task was not created');
      const attempt = (visitor: Visitor) =>
        visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/done', {
          params: { path: { workspaceId, recordId: data.id } },
        });

      expect((await attempt(viewer.visitor)).response.status).toBe(403);
      expect((await attempt(owner.visitor)).response.status).toBe(200);
    });
  });

  describe('recurring tasks', () => {
    it('repeats a task done: its due date moves to the next occurrence and it stays open', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Service the car',
        { dueOn: '2027-03-02' },
        { rule: 'FREQ=YEARLY' },
      );

      const { data } = await markDone(member, task);

      expect(data?.lifecycleState).toBe('open');
      expect(data?.fields.dueOn).toBe('2028-03-02');
      expect(data?.recurrence).toEqual({ rule: 'FREQ=YEARLY;INTERVAL=1' });
    });

    it('skips the occurrences already over when it is done late', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Take the bins out',
        { dueOn: '2027-02-01' },
        { rule: 'FREQ=WEEKLY' },
      );

      const { data } = await markDone(member, task);

      expect(data?.fields.dueOn).toBe('2027-03-08');
    });

    it('takes the occurrence done off the attention list and reminds again for the next', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Take the bins out',
        { dueOn: '2027-03-03' },
        { rule: 'FREQ=WEEKLY' },
      );
      await markDone(member, task);

      expect((await attentionOf(member)).upcoming).toEqual([
        expect.objectContaining({ recordId: task, date: '2027-03-10' }),
      ]);
      expect(await overdueTaskIds(member)).toEqual([]);
    });

    it('takes the occurrence done off the attention list even once its reminder came', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Take the bins out',
        { dueOn: '2027-03-03' },
        { rule: 'FREQ=WEEKLY' },
      );
      await daysPass(2);
      await omniva.mail.waitForMessageTo(member.email, {
        subject: 'Reminder:',
        timeoutMs: DELIVERY_TIMEOUT_MS,
      });
      expect((await attentionOf(member)).upcoming.map(({ date }) => date)).toContain('2027-03-03');

      await markDone(member, task);

      expect((await attentionOf(member)).upcoming.map(({ date }) => date)).toEqual(['2027-03-10']);
    });

    it('puts the previous due date back when a repeating task just marked done is reopened', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Service the car',
        { dueOn: '2027-03-02' },
        { rule: 'FREQ=YEARLY' },
      );
      await markDone(member, task);

      const { data } = await reopen(member, task);

      expect(data?.fields.dueOn).toBe('2027-03-02');
      expect(data?.lifecycleState).toBe('open');
      expect((await attentionOf(member)).upcoming).toEqual([
        expect.objectContaining({ recordId: task, date: '2027-03-02' }),
      ]);
    });

    it('reopens a repeating task once only: a second reopen leaves the date as it is', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Service the car',
        { dueOn: '2027-03-02' },
        { rule: 'FREQ=YEARLY' },
      );
      await markDone(member, task);
      await reopen(member, task);

      const { data } = await reopen(member, task);

      expect(data?.fields.dueOn).toBe('2027-03-02');
    });

    it('leaves a repeating task that was not just done as it is when reopened', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Service the car',
        { dueOn: '2027-03-02' },
        { rule: 'FREQ=YEARLY' },
      );

      const { data } = await reopen(member, task);

      expect(data?.fields.dueOn).toBe('2027-03-02');
    });

    it('notes a repeating task done in its history with the date it moved to', async () => {
      const member = await newMember();
      const task = await create(
        member,
        'task',
        'Service the car',
        { dueOn: '2027-03-02' },
        { rule: 'FREQ=YEARLY' },
      );

      await markDone(member, task);

      const { data } = await member.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/history',
        { params: { path: { workspaceId: member.workspaceId, recordId: task } } },
      );
      expect(data?.entries.map(({ action }) => action)).toEqual(['created', 'done_repeating']);
      expect(data?.entries[1]?.changes).toEqual([
        { field: 'fields.dueOn', before: '2027-03-02', after: '2028-03-02' },
      ]);
    });
  });
});
