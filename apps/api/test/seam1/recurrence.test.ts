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
      body: body as components['schemas']['UpdateRecordRequest'],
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
      const unsaid = await create(subscription({ renewsOn: '2027-03-31' }, { rule: 'FREQ=MONTHLY' }));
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
});
