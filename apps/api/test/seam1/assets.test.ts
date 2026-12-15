import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');

/** A reminder this close is emailed straight away; a further one waits for the weekly digest. */
const URGENT_REMINDER = [{ keyDateField: 'renewsOn', daysBefore: 3 }] as const;

interface Member {
  readonly user: Visitor;
  readonly workspaceId: string;
  readonly email: string;
}

/** The lifecycle of an Item: warranty, upkeep, claims and disposal (spec H2, 92–100). */
describe('assets lifecycle', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    omniva.clock.setTo(TODAY);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(TODAY);
    const user = await signedInUser(omniva);
    const { personalWorkspace, user: account } = await currentSessionOf(user);
    return { user, workspaceId: personalWorkspace.id, email: account.email };
  }

  async function newRecord(
    { user, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string | number> = {},
    reminderRules?: readonly { keyDateField: string; daysBefore: number }[],
  ): Promise<string> {
    const { data, error } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey,
        title,
        fields,
        ...(reminderRules !== undefined && { reminderRules: [...reminderRules] }),
      },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  describe('warranty status', () => {
    async function warrantyOf({ user, workspaceId }: Member, recordId: string) {
      const { data, response } = await user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/warranty',
        { params: { path: { workspaceId, recordId } } },
      );
      if (!data) throw new Error(`Warranty status was refused: ${String(response.status)}`);
      return data;
    }

    it('says an item is under warranty until the day the warranty ends', async () => {
      const member = await newMember();
      const washer = await newRecord(member, 'appliance', 'Washing machine', {
        warrantyExpiresOn: '2027-06-30',
      });

      expect(await warrantyOf(member, washer)).toEqual({
        status: 'under_warranty',
        endsOn: '2027-06-30',
      });
    });

    it('says the warranty has passed once its day has gone by', async () => {
      const member = await newMember();
      const phone = await newRecord(member, 'electronics', 'Phone', {
        warrantyExpiresOn: '2027-02-28',
      });

      expect(await warrantyOf(member, phone)).toEqual({
        status: 'past_warranty',
        endsOn: '2027-02-28',
      });
    });

    it('keeps a month-only warranty running until its whole month has passed', async () => {
      const member = await newMember();
      const thisMonth = await newRecord(member, 'appliance', 'Dryer', {
        warrantyExpiresOn: '2027-03',
      });
      const lastMonth = await newRecord(member, 'appliance', 'Oven', {
        warrantyExpiresOn: '2027-02',
      });

      expect(await warrantyOf(member, thisMonth)).toEqual({
        status: 'under_warranty',
        endsOn: '2027-03',
      });
      expect((await warrantyOf(member, lastMonth)).status).toBe('past_warranty');
    });

    it('says nothing is recorded when the date is missing or the item has no warranty', async () => {
      const member = await newMember();
      const unknown = await newRecord(member, 'electronics', 'Laptop', {
        warrantyExpiresOn: 'missing',
      });
      const sofa = await newRecord(member, 'furniture', 'Sofa');

      expect(await warrantyOf(member, unknown)).toEqual({ status: 'not_recorded' });
      expect(await warrantyOf(member, sofa)).toEqual({ status: 'not_recorded' });
    });

    it('is on a car too, whose warranty end is a Key date with a reminder', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car', {
        warrantyExpiresOn: '2027-09-01',
      });

      expect(await warrantyOf(member, car)).toEqual({
        status: 'under_warranty',
        endsOn: '2027-09-01',
      });
    });

    it('refuses a record that is not in the workspace', async () => {
      const member = await newMember();
      const other = await newMember();
      const theirs = await newRecord(other, 'appliance', 'Theirs', {
        warrantyExpiresOn: '2027-06-30',
      });

      const { response } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/warranty',
        { params: { path: { workspaceId: member.workspaceId, recordId: theirs } } },
      );

      expect(response.status).toBe(404);
    });
  });

  async function linksOf({ user, workspaceId }: Member, recordId: string) {
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId } },
    });
    return data?.links ?? [];
  }

  async function costOf({ user, workspaceId }: Member, recordId: string) {
    const { data } = await user.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
      { params: { path: { workspaceId, recordId } } },
    );
    if (!data) throw new Error('No cost of ownership');
    return data;
  }

  describe('maintenance and repairs', () => {
    function logMaintenance(
      { user, workspaceId }: Member,
      itemId: string,
      body: {
        title: string;
        kind: 'maintenance' | 'repair';
        doneOn: string;
        details?: string;
        cost?: { minorUnits: number; currency: string };
        doneById?: string;
      },
    ) {
      return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/maintenance', {
        params: { path: { workspaceId, recordId: itemId } },
        body,
      });
    }

    it('logs a repair as an Event that maintains the item, with the cost it added', async () => {
      const member = await newMember();
      const washer = await newRecord(member, 'appliance', 'Washing machine');

      const { data, response } = await logMaintenance(member, washer, {
        title: 'New drum bearing',
        kind: 'repair',
        doneOn: '2027-02-10',
        details: 'Noisy on spin',
        cost: { minorUnits: 14_500, currency: 'EUR' },
      });

      expect(response.status).toBe(201);
      expect(data?.maintenance).toMatchObject({
        typeKey: 'maintenance',
        title: 'New drum bearing',
        fields: { kind: 'repair', doneOn: '2027-02-10', details: 'Noisy on spin' },
      });
      expect(data?.cost).toMatchObject({
        typeKey: 'cost',
        fields: { amount: 14_500, currency: 'EUR', spentOn: '2027-02-10' },
      });
      const links = await linksOf(member, washer);
      expect(
        links.map(({ relationship, direction, record }) => [relationship, direction, record.title]),
      ).toEqual(
        expect.arrayContaining([
          ['maintains', 'incoming', 'New drum bearing'],
          ['costs', 'incoming', 'New drum bearing'],
        ]),
      );
      const cost = await costOf(member, washer);
      expect(cost.included.map(({ title }) => title)).toEqual(['New drum bearing']);
      expect(cost.recorded.unconverted).toEqual([{ minorUnits: 14_500, currency: 'EUR' }]);
    });

    it('adds each repair to what the item has cost so far', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      await logMaintenance(member, car, {
        title: 'Annual service',
        kind: 'maintenance',
        doneOn: '2026-11-20',
        cost: { minorUnits: 21_000, currency: 'EUR' },
      });
      await logMaintenance(member, car, {
        title: 'New tyres',
        kind: 'repair',
        doneOn: '2027-01-15',
        cost: { minorUnits: 40_000, currency: 'EUR' },
      });

      const cost = await costOf(member, car);

      expect(cost.included.map(({ title }) => title).sort()).toEqual([
        'Annual service',
        'New tyres',
      ]);
      expect(cost.recorded.unconverted).toEqual([{ minorUnits: 61_000, currency: 'EUR' }]);
    });

    it('logs work that cost nothing, and work done long ago, without any reminder', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Old car');

      const { data, response } = await logMaintenance(member, car, {
        title: 'Oil change',
        kind: 'maintenance',
        doneOn: '2019-05-02',
      });

      expect(response.status).toBe(201);
      expect(data?.cost).toBeNull();
      expect(data?.maintenance.reminderRules).toEqual([]);
    });

    it('names the person who did the work among the people involved', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const mechanic = await newRecord(member, 'person', 'Sam the mechanic');

      const { data } = await logMaintenance(member, car, {
        title: 'Brake pads',
        kind: 'repair',
        doneOn: '2027-02-01',
        doneById: mechanic,
      });

      const links = await linksOf(member, data?.maintenance.id ?? '');
      expect(links.map(({ relationship, record }) => [relationship, record.title])).toEqual(
        expect.arrayContaining([['involves', 'Sam the mechanic']]),
      );
    });

    it('is refused for a record that is not an item, and for someone who is not a person', async () => {
      const member = await newMember();
      const sam = await newRecord(member, 'person', 'Sam');
      const car = await newRecord(member, 'vehicle', 'Family car');
      const policy = await newRecord(member, 'insurance_policy', 'Car insurance');
      const work = { title: 'Service', kind: 'maintenance', doneOn: '2027-02-01' } as const;

      const onPerson = await logMaintenance(member, sam, work);
      const byPolicy = await logMaintenance(member, car, { ...work, doneById: policy });

      expect(onPerson.response.status).toBe(409);
      expect(byPolicy.response.status).toBe(409);
      expect(await linksOf(member, car)).toEqual([]);
    });

    it('is not logged when its cost is refused: nothing is half made', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');

      const { response } = await logMaintenance(member, car, {
        title: 'Service',
        kind: 'maintenance',
        doneOn: '2027-02-01',
        cost: { minorUnits: 100, currency: 'NOT' },
      });

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(await linksOf(member, car)).toEqual([]);
      const { data } = await member.user.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId: member.workspaceId }, query: { module: 'assets' } },
      });
      expect(data?.records.map(({ typeKey }) => typeKey)).toEqual(['vehicle']);
    });
  });

  describe('claims', () => {
    function trackClaim(
      { user, workspaceId }: Member,
      itemId: string,
      body: { title: string; referenceNumber?: string; notes?: string; followUpOn?: string },
    ) {
      return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/claims', {
        params: { path: { workspaceId, recordId: itemId } },
        body,
      });
    }

    it('tracks a claim as a Task linked to the item, with its reference, notes and follow-up date', async () => {
      const member = await newMember();
      const washer = await newRecord(member, 'appliance', 'Washing machine', {
        warrantyExpiresOn: '2027-06-30',
      });

      const { data, response } = await trackClaim(member, washer, {
        title: 'Warranty claim: drum bearing',
        referenceNumber: 'WM-2027-8841',
        notes: 'Technician visits on Friday',
        followUpOn: '2027-03-15',
      });

      expect(response.status).toBe(201);
      expect(data).toMatchObject({
        typeKey: 'task',
        title: 'Warranty claim: drum bearing',
        lifecycleState: 'open',
        tags: ['claim'],
        fields: { dueOn: '2027-03-15' },
      });
      expect(data?.fields.details).toContain('WM-2027-8841');
      expect(data?.fields.details).toContain('Technician visits on Friday');
      const links = await linksOf(member, washer);
      expect(links.map(({ record }) => record.id)).toEqual([data?.id]);
    });

    it('sets a reminder for the follow-up date, the day before it is due', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');

      const { data } = await trackClaim(member, car, {
        title: 'Insurance claim: dent',
        followUpOn: '2027-03-10',
      });

      expect(data?.reminderRules).toEqual([{ keyDateField: 'dueOn', daysBefore: 1 }]);
    });

    it('tracks a claim with a title alone', async () => {
      const member = await newMember();
      const sofa = await newRecord(member, 'furniture', 'Sofa');

      const { data, response } = await trackClaim(member, sofa, { title: 'Faulty leg' });

      expect(response.status).toBe(201);
      expect(data?.fields).toEqual({});
    });

    it('is refused for a record that is not an item', async () => {
      const member = await newMember();
      const sam = await newRecord(member, 'person', 'Sam');

      const { response } = await trackClaim(member, sam, { title: 'Claim' });

      expect(response.status).toBe(409);
    });
  });

  describe('disposal', () => {
    function dispose(
      { user, workspaceId }: Member,
      itemId: string,
      body: {
        how: 'sold' | 'given_away' | 'discarded';
        disposedOn?: string;
        salePrice?: { minorUnits: number; currency: string };
      },
    ) {
      return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/disposal', {
        params: { path: { workspaceId, recordId: itemId } },
        body,
      });
    }

    async function disposalOf({ user, workspaceId }: Member, itemId: string) {
      const { data, response } = await user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/disposal',
        { params: { path: { workspaceId, recordId: itemId } } },
      );
      if (!data) throw new Error(`The disposal was refused: ${String(response.status)}`);
      return data;
    }

    function confirmEnded({ user, workspaceId }: Member, itemId: string, obligationId: string) {
      return user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/disposal/obligations/{obligationId}/ended',
        { params: { path: { workspaceId, recordId: itemId, obligationId } } },
      );
    }

    async function recordOf({ user, workspaceId }: Member, recordId: string) {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('No such record');
      return data;
    }

    async function link(
      { user, workspaceId }: Member,
      fromRecordId: string,
      relationship: 'covers' | 'costs' | 'replaces' | 'attached_to',
      toRecordId: string,
    ) {
      await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: fromRecordId } },
        body: { toRecordId, relationship },
      });
    }

    async function remindersTo({ email }: Member): Promise<readonly string[]> {
      const messages = await omniva.mail.messagesTo(email);
      return messages.map(({ subject }) => subject).filter((s) => s.startsWith('Reminder:'));
    }

    async function daysPass(days: number): Promise<void> {
      for (let day = 0; day < days; day += 1) {
        omniva.clock.advanceBy(24 * 60 * 60 * 1000);
        await omniva.remindersChecked();
      }
    }

    it('marks a car sold, with the price it sold for, and says so in its history', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');

      const { data, response } = await dispose(member, car, {
        how: 'sold',
        salePrice: { minorUnits: 850_000, currency: 'EUR' },
      });

      expect(response.status).toBe(201);
      expect(data?.record).toMatchObject({ id: car, lifecycleState: 'disposed' });
      const expected = {
        how: 'sold',
        disposedOn: '2027-03-01',
        salePrice: { minorUnits: 850_000, currency: 'EUR' },
      };
      expect(data?.disposal).toEqual(expected);
      expect((await disposalOf(member, car)).disposal).toEqual(expected);
      const { data: history } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/history',
        { params: { path: { workspaceId: member.workspaceId, recordId: car } } },
      );
      expect(history?.entries.flatMap(({ changes }) => changes)).toContainEqual({
        field: 'lifecycleState',
        before: 'owned',
        after: 'disposed',
      });
    });

    it('gives away or discards an item without a price, on the day the user says', async () => {
      const member = await newMember();
      const sofa = await newRecord(member, 'furniture', 'Sofa');
      const toaster = await newRecord(member, 'appliance', 'Toaster');

      const away = await dispose(member, sofa, { how: 'given_away', disposedOn: '2027-02-20' });
      const binned = await dispose(member, toaster, { how: 'discarded' });

      expect(away.data?.disposal).toEqual({
        how: 'given_away',
        disposedOn: '2027-02-20',
        salePrice: null,
      });
      expect(binned.data?.disposal.salePrice).toBeNull();
    });

    it('takes a sale price only for an item that was sold', async () => {
      const member = await newMember();
      const sofa = await newRecord(member, 'furniture', 'Sofa');

      const { response } = await dispose(member, sofa, {
        how: 'given_away',
        salePrice: { minorUnits: 100, currency: 'EUR' },
      });

      expect(response.status).toBe(400);
      expect((await recordOf(member, sofa)).lifecycleState).toBe('owned');
    });

    it('is refused for an item already disposed, and for a record that is not an item', async () => {
      const member = await newMember();
      const sofa = await newRecord(member, 'furniture', 'Sofa');
      const sam = await newRecord(member, 'person', 'Sam');
      await dispose(member, sofa, { how: 'discarded' });

      const again = await dispose(member, sofa, { how: 'sold' });
      const person = await dispose(member, sam, { how: 'discarded' });

      expect(again.response.status).toBe(409);
      expect(person.response.status).toBe(409);
    });

    it('asks about each linked Obligation that has not ended, and about nothing else', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const insurance = await newRecord(member, 'insurance_policy', 'Car insurance');
      const loan = await newRecord(member, 'loan', 'Car loan');
      const oldPolicy = await newRecord(member, 'insurance_policy', 'Last year’s policy');
      const unrelated = await newRecord(member, 'insurance_policy', 'Home insurance');
      const purchase = await newRecord(member, 'cost', 'Purchase', {
        amount: 100,
        currency: 'EUR',
      });
      await link(member, insurance, 'covers', car);
      await link(member, loan, 'costs', car);
      await link(member, oldPolicy, 'covers', car);
      await link(member, purchase, 'costs', car);
      await member.user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/cancellation', {
        params: { path: { workspaceId: member.workspaceId, recordId: oldPolicy } },
      });
      await member.user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/confirm',
        { params: { path: { workspaceId: member.workspaceId, recordId: oldPolicy } } },
      );

      const { data } = await dispose(member, car, { how: 'sold' });

      expect(
        data?.toAskAbout.map(({ id, title, lifecycleState }) => [id, title, lifecycleState]),
      ).toEqual(
        expect.arrayContaining([
          [insurance, 'Car insurance', 'active'],
          [loan, 'Car loan', 'active'],
        ]),
      );
      expect(data?.toAskAbout).toHaveLength(2);
      expect(data?.toAskAbout.map(({ id }) => id)).not.toContain(unrelated);
      expect((await disposalOf(member, car)).toAskAbout).toEqual(data?.toAskAbout);
    });

    it('leaves an Obligation as it was, with its reminders coming, until the user confirms it ended', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const insurance = await newRecord(
        member,
        'insurance_policy',
        'Car insurance',
        {
          renewsOn: '2027-04-10',
        },
        URGENT_REMINDER,
      );
      await link(member, insurance, 'covers', car);
      await omniva.recordChangesPassedOn();

      await dispose(member, car, { how: 'sold' });
      await daysPass(45);

      expect((await recordOf(member, insurance)).lifecycleState).toBe('active');
      await expect
        .poll(() => remindersTo(member), { timeout: 15_000 })
        .toEqual(['Reminder: Car insurance']);
    });

    it('stops the reminders of an Obligation once the user confirms it has ended', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const insurance = await newRecord(
        member,
        'insurance_policy',
        'Car insurance',
        {
          renewsOn: '2027-04-10',
        },
        URGENT_REMINDER,
      );
      await link(member, insurance, 'covers', car);
      await dispose(member, car, { how: 'sold' });

      const { data, response } = await confirmEnded(member, car, insurance);
      await omniva.recordChangesPassedOn();
      await daysPass(60);

      expect(response.status).toBe(200);
      expect(data?.lifecycleState).toBe('ended');
      expect(await remindersTo(member)).toEqual([]);
      expect((await disposalOf(member, car)).toAskAbout).toEqual([]);
    });

    it('finishes the Task of a cancellation the user had started when they confirm the end', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const insurance = await newRecord(
        member,
        'insurance_policy',
        'Car insurance',
        {
          renewsOn: '2027-04-10',
        },
        URGENT_REMINDER,
      );
      await link(member, insurance, 'covers', car);
      const { data: started } = await member.user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation',
        { params: { path: { workspaceId: member.workspaceId, recordId: insurance } } },
      );
      await dispose(member, car, { how: 'sold' });

      await confirmEnded(member, car, insurance);
      await confirmEnded(member, car, insurance);

      expect((await recordOf(member, insurance)).lifecycleState).toBe('ended');
      expect((await recordOf(member, started?.task.id ?? '')).lifecycleState).toBe('done');
    });

    it('does not end an Obligation that is not linked to the item, or for an item still owned', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const owned = await newRecord(member, 'vehicle', 'Other car');
      const insurance = await newRecord(member, 'insurance_policy', 'Car insurance');
      const stranger = await newRecord(member, 'insurance_policy', 'Home insurance');
      await link(member, insurance, 'covers', car);
      await link(member, insurance, 'covers', owned);

      const stillOwned = await confirmEnded(member, owned, insurance);
      await dispose(member, car, { how: 'sold' });
      const notLinked = await confirmEnded(member, car, stranger);

      expect(stillOwned.response.status).toBe(409);
      expect(notLinked.response.status).toBe(404);
      expect((await recordOf(member, stranger)).lifecycleState).toBe('active');
      expect((await recordOf(member, insurance)).lifecycleState).toBe('active');
    });

    it('ends the warranty with the item: no more reminders and nothing left to read', async () => {
      const member = await newMember();
      const washer = await newRecord(
        member,
        'appliance',
        'Washing machine',
        {
          warrantyExpiresOn: '2027-04-10',
        },
        [{ keyDateField: 'warrantyExpiresOn', daysBefore: 3 }],
      );
      const proof = await newRecord(
        member,
        'warranty_document',
        'Washer warranty',
        {
          expiresOn: '2027-04-10',
        },
        [{ keyDateField: 'expiresOn', daysBefore: 3 }],
      );
      await link(member, proof, 'attached_to', washer);
      await omniva.recordChangesPassedOn();

      await dispose(member, washer, { how: 'given_away' });
      await daysPass(60);

      expect(await disposalOf(member, washer)).toMatchObject({ toAskAbout: [] });
      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/warranty',
        { params: { path: { workspaceId: member.workspaceId, recordId: washer } } },
      );
      expect(data).toEqual({ status: 'ended_with_item' });
      expect(await remindersTo(member)).toEqual([]);
    });

    it('takes a disposed item’s dates off the attention list', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car', {
        registrationExpiresOn: '2027-03-10',
        inspectionDueOn: 'missing',
      });
      await dispose(member, car, { how: 'sold' });

      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/key-dates/attention',
        { params: { path: { workspaceId: member.workspaceId } } },
      );

      const recordIds = [...(data?.upcoming ?? []), ...(data?.missing ?? [])].map(
        ({ recordId }) => recordId,
      );
      expect(recordIds).not.toContain(car);
    });

    it('keeps the history of an item when a new one replaces it', async () => {
      const member = await newMember();
      const oldCar = await newRecord(member, 'vehicle', 'Old car');
      const newCar = await newRecord(member, 'vehicle', 'New car');
      await link(member, newCar, 'replaces', oldCar);
      await dispose(member, oldCar, {
        how: 'sold',
        salePrice: { minorUnits: 300_000, currency: 'EUR' },
      });

      const fromOld = await linksOf(member, oldCar);
      const fromNew = await linksOf(member, newCar);

      expect(
        fromOld.map(({ relationship, direction, record }) => [
          relationship,
          direction,
          record.title,
        ]),
      ).toEqual(expect.arrayContaining([['replaces', 'incoming', 'New car']]));
      expect(
        fromNew.map(({ relationship, direction, record }) => [
          relationship,
          direction,
          record.title,
        ]),
      ).toEqual([['replaces', 'outgoing', 'Old car']]);
      expect((await recordOf(member, oldCar)).lifecycleState).toBe('disposed');
      const { data: history } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/history',
        { params: { path: { workspaceId: member.workspaceId, recordId: oldCar } } },
      );
      expect(history?.entries.map(({ action }) => action)).toEqual(
        expect.arrayContaining(['created', 'linked', 'updated']),
      );
    });
  });
});
