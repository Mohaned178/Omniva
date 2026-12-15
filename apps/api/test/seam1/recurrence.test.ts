import type { components } from '@omniva/api-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface RecurringUser {
  readonly visitor: Visitor;
  readonly workspaceId: string;
}

/** Recurring Key dates on Obligations, Tasks and Events (spec D55, D58; ticket 09). */
describe('Recurrence', () => {
  let omniva: OmnivaHarness;
  let user: RecurringUser;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    user = { visitor, workspaceId: (await currentSessionOf(visitor)).personalWorkspace.id };
  });
  afterAll(async () => {
    await omniva.stop();
  });

  function create(body: Record<string, unknown>) {
    return user.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: user.workspaceId } },
      body: body as components['schemas']['CreateRecordRequest'],
    });
  }

  function update(recordId: string, body: Record<string, unknown>) {
    return user.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: user.workspaceId, recordId } },
      body,
    });
  }

  const subscription = (fields: Record<string, string>, recurrence?: unknown) => ({
    typeKey: 'stand_in_subscription',
    title: 'Streaming',
    fields,
    ...(recurrence !== undefined && { recurrence }),
  });

  describe('on a record', () => {
    it('repeats an Obligation by the cycle given, and shows it on the record in one form', async () => {
      const { data, response } = await create(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
      );

      expect(response.status).toBe(201);
      expect(data?.recurrence).toEqual({ rule: 'FREQ=MONTHLY;INTERVAL=1', isAutoRenewing: true });
    });

    it('repeats Tasks and Events, which renew nothing', async () => {
      const task = await create({
        typeKey: 'stand_in_task',
        title: 'Service the car',
        fields: { dueOn: '2027-06-01' },
        recurrence: { rule: 'FREQ=YEARLY' },
      });
      const birthday = await create({
        typeKey: 'stand_in_event',
        title: 'Mum’s birthday',
        fields: { startsAt: '1960-04-20' },
        recurrence: { rule: 'FREQ=YEARLY' },
      });

      expect(task.data?.recurrence).toEqual({ rule: 'FREQ=YEARLY;INTERVAL=1' });
      expect(birthday.data?.recurrence).toEqual({ rule: 'FREQ=YEARLY;INTERVAL=1' });
    });

    it('has no recurrence unless one is given', async () => {
      const { data } = await create(subscription({ renewsOn: '2027-03-31' }));

      expect(data?.recurrence).toBeNull();
    });

    it('changes the cycle, and clears it, when the record is updated', async () => {
      const { data: created } = await create(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
      );
      const recordId = created?.id ?? '';

      const changed = await update(recordId, {
        recurrence: { rule: 'FREQ=MONTHLY;INTERVAL=3', isAutoRenewing: false },
      });
      const titled = await update(recordId, { title: 'Streaming, family plan' });
      const cleared = await update(recordId, { recurrence: null });

      expect(changed.data?.recurrence).toEqual({
        rule: 'FREQ=MONTHLY;INTERVAL=3',
        isAutoRenewing: false,
      });
      expect(titled.data?.recurrence).toEqual(changed.data?.recurrence);
      expect(cleared.data?.recurrence).toBeNull();
    });

    it('refuses a recurrence on a Type whose dates do not repeat', async () => {
      const { response } = await create({
        typeKey: 'vehicle',
        title: 'Car',
        fields: { registrationExpiresOn: '2027-09-30' },
        recurrence: { rule: 'FREQ=YEARLY' },
      });

      expect(response.status).toBe(400);
    });

    it('refuses a rule Omniva does not repeat by', async () => {
      for (const rule of ['FREQ=HOURLY', 'FREQ=MONTHLY;COUNT=12', 'every month']) {
        const { response } = await create(
          subscription({ renewsOn: '2027-03-31' }, { rule, isAutoRenewing: true }),
        );
        expect(response.status, rule).toBe(400);
      }
    });

    it('asks of an Obligation alone whether it renews automatically', async () => {
      const unsaid = await create(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY' }),
      );
      const eventThatRenews = await create({
        typeKey: 'stand_in_event',
        title: 'Birthday',
        fields: { startsAt: '1960-04-20' },
        recurrence: { rule: 'FREQ=YEARLY', isAutoRenewing: true },
      });

      expect(unsaid.response.status).toBe(400);
      expect(eventThatRenews.response.status).toBe(400);
    });

    it('refuses a recurrence without the exact day it repeats from', async () => {
      for (const fields of [{ renewsOn: '2027-03' }, { renewsOn: 'missing' }, {}]) {
        const { response } = await create(
          subscription(fields, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
        );
        expect(response.status, JSON.stringify(fields)).toBe(400);
      }
    });

    it('refuses a reminder that would come before the occurrence before it', async () => {
      const { response } = await create({
        ...subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
        reminderRules: [{ keyDateField: 'renewsOn', daysBefore: 30 }],
      });

      expect(response.status).toBe(400);
    });

    it('fits Omniva’s default reminders to a cycle given later, and back when it changes again', async () => {
      const { data: created } = await create(subscription({ renewsOn: '2027-03-31' }));
      const recordId = created?.id ?? '';

      const monthly = await update(recordId, {
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      });
      const yearly = await update(recordId, {
        recurrence: { rule: 'FREQ=YEARLY', isAutoRenewing: true },
      });

      expect(created?.reminderRules).toEqual([{ keyDateField: 'renewsOn', daysBefore: 30 }]);
      expect(monthly.response.status).toBe(200);
      expect(monthly.data?.reminderRules).toEqual([]);
      expect(yearly.data?.reminderRules).toEqual([{ keyDateField: 'renewsOn', daysBefore: 30 }]);
    });

    it('refuses a cycle that the user’s own reminder would come too early for', async () => {
      const { data: created } = await create({
        ...subscription({ renewsOn: '2027-03-31' }),
        reminderRules: [{ keyDateField: 'renewsOn', daysBefore: 45 }],
      });

      const { response } = await update(created?.id ?? '', {
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      });

      expect(response.status).toBe(400);
    });

    it('leaves out a default reminder that would come before the occurrence before it', async () => {
      const monthly = await create(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
      );
      const yearly = await create(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=YEARLY', isAutoRenewing: true }),
      );

      expect(monthly.data?.reminderRules).toEqual([]);
      expect(yearly.data?.reminderRules).toEqual([{ keyDateField: 'renewsOn', daysBefore: 30 }]);
    });
  });

  describe('the occurrence window', () => {
    async function occurrencesOf(recordId: string) {
      const { data, response } = await user.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/occurrences',
        { params: { path: { workspaceId: user.workspaceId, recordId } } },
      );
      if (response.status !== 200 || !data) throw new Error(`Got ${String(response.status)}`);
      return data.occurrences;
    }

    async function created(body: Record<string, unknown>): Promise<string> {
      const { data } = await create({ reminderRules: [], ...body });
      if (!data) throw new Error('The record was not created');
      return data.id;
    }

    async function movedTo(timeZone: string): Promise<void> {
      await user.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId: user.workspaceId } },
        body: { timeZone, quietHours: null },
      });
    }

    it('lists an auto-renewing renewal’s occurrences for the thirteen months ahead, on the last day of shorter months', async () => {
      const recordId = await created(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: true }),
      );

      const occurrences = await occurrencesOf(recordId);

      expect(occurrences.map(({ date }) => date)).toEqual([
        '2027-03-31',
        '2027-04-30',
        '2027-05-31',
        '2027-06-30',
        '2027-07-31',
        '2027-08-31',
        '2027-09-30',
        '2027-10-31',
        '2027-11-30',
        '2027-12-31',
        '2028-01-31',
        '2028-02-29',
        '2028-03-31',
      ]);
      expect(occurrences[0]).toEqual({
        fieldKey: 'renewsOn',
        date: '2027-03-31',
        precision: 'exact',
        startsAt: null,
        timeZone: null,
        snoozedUntil: null,
      });
    });

    it('lists only the renewal itself for a commitment that needs the user to renew it', async () => {
      const recordId = await created(
        subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY', isAutoRenewing: false }),
      );

      expect((await occurrencesOf(recordId)).map(({ date }) => date)).toEqual(['2027-03-31']);
    });

    it('lists a birthday from this year’s, with no time zone of its own', async () => {
      const recordId = await created({
        typeKey: 'stand_in_event',
        title: 'Birthday',
        fields: { startsAt: '1960-04-20' },
        recurrence: { rule: 'FREQ=YEARLY' },
      });

      expect(await occurrencesOf(recordId)).toEqual([
        {
          fieldKey: 'startsAt',
          date: '2027-04-20',
          precision: 'exact',
          startsAt: null,
          timeZone: null,
          snoozedUntil: null,
        },
      ]);
    });

    it('keeps a weekly class at 18:00 in Berlin across the change to summer time', async () => {
      const recordId = await created({
        typeKey: 'stand_in_event',
        title: 'Climbing class',
        fields: { startsAt: '2027-03-19T18:00+01:00[Europe/Berlin]' },
        recurrence: { rule: 'FREQ=WEEKLY' },
      });

      const occurrences = await occurrencesOf(recordId);

      expect(occurrences.slice(0, 3)).toEqual([
        {
          fieldKey: 'startsAt',
          date: '2027-03-19',
          precision: 'exact',
          startsAt: '2027-03-19T17:00:00.000Z',
          timeZone: 'Europe/Berlin',
          snoozedUntil: null,
        },
        {
          fieldKey: 'startsAt',
          date: '2027-03-26',
          precision: 'exact',
          startsAt: '2027-03-26T17:00:00.000Z',
          timeZone: 'Europe/Berlin',
          snoozedUntil: null,
        },
        {
          fieldKey: 'startsAt',
          date: '2027-04-02',
          precision: 'exact',
          startsAt: '2027-04-02T16:00:00.000Z',
          timeZone: 'Europe/Berlin',
          snoozedUntil: null,
        },
      ]);
    });

    it('keeps date-only occurrences on their days, and timed ones at their instants, when the user moves time zone', async () => {
      const birthday = await created({
        typeKey: 'stand_in_event',
        title: 'Birthday',
        fields: { startsAt: '1960-04-20' },
        recurrence: { rule: 'FREQ=YEARLY' },
      });
      const lesson = await created({
        typeKey: 'stand_in_event',
        title: 'Piano lesson',
        fields: { startsAt: '2027-03-23T09:30-04:00[America/New_York]' },
        recurrence: { rule: 'FREQ=WEEKLY;INTERVAL=2' },
      });
      const before = [await occurrencesOf(birthday), (await occurrencesOf(lesson)).slice(0, 4)];

      await movedTo('Asia/Tokyo');
      const after = [await occurrencesOf(birthday), (await occurrencesOf(lesson)).slice(0, 4)];
      await movedTo('UTC');

      expect(after).toEqual(before);
    });

    it('finds no occurrences of a record that exists nowhere', async () => {
      const { response } = await user.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/occurrences',
        { params: { path: { workspaceId: user.workspaceId, recordId: crypto.randomUUID() } } },
      );

      expect(response.status).toBe(404);
    });
  });
});
