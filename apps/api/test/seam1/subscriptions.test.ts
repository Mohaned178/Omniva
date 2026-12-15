import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { forgetExchangeRates } from './support/exchange-rate-cache.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedExchangeRates } from './support/scripted-exchange-rates.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');

const MONTHLY = { rule: 'FREQ=MONTHLY', isAutoRenewing: true };
const YEARLY = { rule: 'FREQ=YEARLY', isAutoRenewing: true };

interface Member {
  readonly user: Visitor;
  readonly workspaceId: string;
  readonly mePersonId: string;
}

/** Subscriptions & Services, the All recurring view and cancelling safely (spec H3, 101–106). */
describe('subscriptions and the All recurring view', () => {
  const rates = new ScriptedExchangeRates();
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    await forgetExchangeRates();
    omniva = await OmnivaHarness.start({ exchangeRates: rates });
    omniva.clock.setTo(TODAY);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(mainCurrency?: string): Promise<Member> {
    omniva.clock.setTo(TODAY);
    const user = await signedInUser(omniva);
    const { personalWorkspace } = await currentSessionOf(user);
    const member = {
      user,
      workspaceId: personalWorkspace.id,
      mePersonId: personalWorkspace.mePersonId,
    };
    if (mainCurrency !== undefined) {
      await user.api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId: member.workspaceId } },
        body: { timeZone: 'UTC', quietHours: null, mainCurrency },
      });
    }
    return member;
  }

  async function newRecord(
    { user, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string | number> = {},
    recurrence?: { rule: string; isAutoRenewing: boolean },
  ): Promise<string> {
    const { data, error } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields, ...(recurrence !== undefined && { recurrence }) },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  async function recurringOf({ user, workspaceId }: Member) {
    const { data, response } = await user.api.GET('/v1/workspaces/{workspaceId}/recurring', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error(`All recurring was refused: ${String(response.status)}`);
    return data;
  }

  async function recordOf({ user, workspaceId }: Member, recordId: string) {
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    if (!data) throw new Error('No such record');
    return data;
  }

  describe('the checklist', () => {
    async function checklistOf({ user, workspaceId }: Member) {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/subscriptions/checklist', {
        params: { path: { workspaceId } },
      });
      return data?.categories ?? [];
    }

    function addFromChecklist(
      { user, workspaceId }: Member,
      services: readonly { categoryKey: string; name: string }[],
    ) {
      return user.api.POST('/v1/workspaces/{workspaceId}/subscriptions/checklist', {
        params: { path: { workspaceId } },
        body: { services: [...services] },
      });
    }

    it('offers common categories and named services, and never a price', async () => {
      const member = await newMember();

      const categories = await checklistOf(member);

      expect(categories.length).toBeGreaterThan(3);
      const streaming = categories.find(({ key }) => key === 'streaming');
      expect(streaming?.services).toEqual(expect.arrayContaining(['Netflix', 'Disney+']));
      for (const category of categories) {
        expect(Object.keys(category).sort()).toEqual(['key', 'services']);
        for (const name of category.services) expect(name).not.toMatch(/[€$£]|\d[.,]\d\d/);
      }
    });

    it('adds many subscriptions at once, each with a name and no price yet', async () => {
      const member = await newMember();

      const { data, response } = await addFromChecklist(member, [
        { categoryKey: 'streaming', name: 'Netflix' },
        { categoryKey: 'music', name: 'Spotify' },
      ]);

      expect(response.status).toBe(201);
      expect(data?.added.map(({ title }) => title)).toEqual(['Netflix', 'Spotify']);
      expect(data?.alreadyThere).toEqual([]);
      for (const added of data?.added ?? []) {
        expect(added.typeKey).toBe('subscription');
        expect(added.lifecycleState).toBe('active');
        expect(added.fields).not.toHaveProperty('cost');
      }
    });

    it('leaves out a service the user already has, so adding again is safe', async () => {
      const member = await newMember();
      await newRecord(member, 'subscription', 'netflix', { cost: 12_99, currency: 'EUR' });

      const { data } = await addFromChecklist(member, [
        { categoryKey: 'streaming', name: 'Netflix' },
        { categoryKey: 'streaming', name: 'Disney+' },
      ]);
      const again = await addFromChecklist(member, [{ categoryKey: 'streaming', name: 'Disney+' }]);

      expect(data?.added.map(({ title }) => title)).toEqual(['Disney+']);
      expect(data?.alreadyThere).toEqual(['Netflix']);
      expect(again.data?.added).toEqual([]);
      expect(again.data?.alreadyThere).toEqual(['Disney+']);
    });

    it('refuses a service that is not on the checklist', async () => {
      const member = await newMember();

      const { response } = await addFromChecklist(member, [
        { categoryKey: 'streaming', name: 'Not a real service' },
      ]);

      expect(response.status).toBe(400);
    });

    it('lists the subscriptions it added in All recurring, as not counted until they have a price', async () => {
      const member = await newMember();
      await addFromChecklist(member, [{ categoryKey: 'streaming', name: 'Netflix' }]);

      const recurring = await recurringOf(member);

      expect(recurring.items).toMatchObject([
        { title: 'Netflix', price: null, cycle: null, isCounted: false },
      ]);
    });
  });

  describe('All recurring', () => {
    it('lists commitments from every module with monthly and yearly totals', async () => {
      const member = await newMember('EUR');
      await newRecord(
        member,
        'subscription',
        'Streaming',
        { cost: 9_99, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await newRecord(
        member,
        'insurance_policy',
        'Car insurance',
        { cost: 480_00, currency: 'EUR', renewsOn: '2027-06-01' },
        YEARLY,
      );
      await newRecord(
        member,
        'rent_or_mortgage',
        'Flat rent',
        { monthlyPayment: 900_00, currency: 'EUR', nextPaymentOn: '2027-03-28' },
        MONTHLY,
      );
      await newRecord(
        member,
        'utility',
        'Electricity',
        { amount: 60_00, currency: 'EUR', nextBillOn: '2027-03-10' },
        MONTHLY,
      );
      await newRecord(
        member,
        'loan',
        'Car loan',
        { monthlyPayment: 400_00, amount: 9_000_00, currency: 'EUR', nextPaymentOn: '2027-03-20' },
        MONTHLY,
      );
      await newRecord(
        member,
        'membership',
        'Climbing gym',
        { cost: 35_00, currency: 'EUR', renewsOn: '2027-04-01' },
        MONTHLY,
      );

      const recurring = await recurringOf(member);

      expect(recurring.items.map(({ title }) => title)).toEqual([
        'Electricity',
        'Streaming',
        'Car loan',
        'Flat rent',
        'Climbing gym',
        'Car insurance',
      ]);
      // 9.99 + 480/12 + 900 + 60 + 400 + 35
      expect(recurring.monthly.converted).toEqual({ minorUnits: 1_444_99, currency: 'EUR' });
      expect(recurring.yearly.converted).toEqual({ minorUnits: 17_339_88, currency: 'EUR' });
      expect(recurring.isApproximate).toBe(false);
      expect(recurring.items[1]).toMatchObject({
        typeKey: 'subscription',
        price: { minorUnits: 9_99, currency: 'EUR' },
        cycle: { frequency: 'monthly', interval: 1 },
        nextRenewalOn: '2027-03-15',
        nextRenewalPrecision: 'exact',
        monthly: { minorUnits: 9_99, currency: 'EUR' },
        yearly: { minorUnits: 119_88, currency: 'EUR' },
        isCounted: true,
      });
    });

    it('says when a renewal is known only to its month, so it can be shown as a month', async () => {
      const member = await newMember('EUR');
      await newRecord(
        member,
        'subscription',
        'Gym',
        { cost: 9_99, currency: 'EUR', renewsOn: '2027-02' },
      );
      await newRecord(member, 'subscription', 'Netflix');

      const { items } = await recurringOf(member);

      expect(items.find(({ title }) => title === 'Gym')).toMatchObject({
        nextRenewalOn: '2027-02-01',
        nextRenewalPrecision: 'month',
      });
      expect(items.find(({ title }) => title === 'Netflix')).toMatchObject({
        nextRenewalOn: null,
        nextRenewalPrecision: null,
      });
    });

    it('shows a renewal timeline: what renews next comes first, undated commitments last', async () => {
      const member = await newMember('EUR');
      await newRecord(member, 'subscription', 'No date yet', { cost: 5_00, currency: 'EUR' });
      await newRecord(
        member,
        'subscription',
        'Later',
        { cost: 5_00, currency: 'EUR', renewsOn: '2027-09-01' },
        YEARLY,
      );
      await newRecord(
        member,
        'subscription',
        'Sooner',
        { cost: 5_00, currency: 'EUR', renewsOn: '2027-03-05' },
        MONTHLY,
      );

      const recurring = await recurringOf(member);

      expect(recurring.items.map(({ title }) => title)).toEqual(['Sooner', 'Later', 'No date yet']);
    });

    it('splits the totals by area', async () => {
      const member = await newMember('EUR');
      await newRecord(
        member,
        'subscription',
        'Streaming',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await newRecord(
        member,
        'rent_or_mortgage',
        'Flat rent',
        { monthlyPayment: 900_00, currency: 'EUR', nextPaymentOn: '2027-03-28' },
        MONTHLY,
      );

      const recurring = await recurringOf(member);

      expect(recurring.byArea).toEqual([
        {
          homeModule: 'home',
          monthly: { converted: { minorUnits: 900_00, currency: 'EUR' }, unconverted: [] },
          yearly: { converted: { minorUnits: 10_800_00, currency: 'EUR' }, unconverted: [] },
        },
        {
          homeModule: 'subscriptions',
          monthly: { converted: { minorUnits: 10_00, currency: 'EUR' }, unconverted: [] },
          yearly: { converted: { minorUnits: 120_00, currency: 'EUR' }, unconverted: [] },
        },
      ]);
    });

    it('converts another currency at a published rate, marks it approximate and names the rate', async () => {
      rates.publish({
        base: 'EUR',
        date: '2027-02-26',
        source: 'test-provider',
        rates: { USD: 1.25 },
      });
      await omniva.exchangeRatesRefreshed();
      const member = await newMember('EUR');
      await newRecord(
        member,
        'subscription',
        'Home',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await newRecord(
        member,
        'subscription',
        'Abroad',
        { cost: 25_00, currency: 'USD', renewsOn: '2027-03-15' },
        MONTHLY,
      );

      const recurring = await recurringOf(member);

      // 25.00 USD at 1.25 dollars to the euro is 20.00 EUR.
      expect(recurring.monthly.converted).toEqual({ minorUnits: 30_00, currency: 'EUR' });
      expect(recurring.isApproximate).toBe(true);
      expect(recurring.conversions).toEqual([
        { from: 'USD', to: 'EUR', rate: 0.8, publishedOn: '2027-02-26', source: 'test-provider' },
      ]);
    });

    it('lists what it cannot count, without a price or a cycle, and leaves it out of the totals', async () => {
      const member = await newMember('EUR');
      await newRecord(
        member,
        'subscription',
        'Counted',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await newRecord(member, 'subscription', 'No price', { renewsOn: '2027-03-16' }, MONTHLY);
      await newRecord(member, 'subscription', 'No cycle', { cost: 7_00, currency: 'EUR' });

      const recurring = await recurringOf(member);

      expect(recurring.monthly.converted).toEqual({ minorUnits: 10_00, currency: 'EUR' });
      const notCounted = recurring.items.filter(({ isCounted }) => !isCounted);
      expect(notCounted.map(({ title }) => title).sort()).toEqual(['No cycle', 'No price']);
    });

    it('leaves out free trials, archived records and commitments that have ended', async () => {
      const member = await newMember('EUR');
      await newRecord(member, 'free_trial', 'Trial', { trialEndsOn: '2027-03-10' });
      const archived = await newRecord(
        member,
        'subscription',
        'Archived',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await member.user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
        params: { path: { workspaceId: member.workspaceId, recordId: archived } },
      });
      const ended = await newRecord(
        member,
        'subscription',
        'Ended',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      await startCancellation(member, ended);
      await confirmCancellation(member, ended);

      const recurring = await recurringOf(member);

      expect(recurring.items).toEqual([]);
      expect(recurring.monthly.converted).toEqual({ minorUnits: 0, currency: 'EUR' });
    });

    it('has no converted total until the user chooses a main currency', async () => {
      const member = await newMember();
      await newRecord(
        member,
        'subscription',
        'Streaming',
        { cost: 10_00, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );

      const recurring = await recurringOf(member);

      expect(recurring.mainCurrency).toBeNull();
      expect(recurring.monthly.converted).toBeNull();
      expect(recurring.monthly.unconverted).toEqual([{ minorUnits: 10_00, currency: 'EUR' }]);
    });
  });

  describe('price changes', () => {
    async function priceHistoryOf({ user, workspaceId }: Member, recordId: string) {
      const { data, response } = await user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/price-history',
        { params: { path: { workspaceId, recordId } } },
      );
      if (!data) throw new Error(`The price history was refused: ${String(response.status)}`);
      return data;
    }

    /** An update replaces a record's fields as a whole, so the new price goes in with the rest. */
    async function changePrice(member: Member, recordId: string, cost: number) {
      const { fields } = await recordOf(member, recordId);
      return member.user.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId } },
        body: { fields: { ...fields, cost } },
      });
    }

    it('keeps each price the subscription has had and shows the year-on-year change', async () => {
      const member = await newMember('EUR');
      const streaming = await newRecord(
        member,
        'subscription',
        'Streaming',
        { cost: 9_99, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );

      omniva.clock.setTo(new Date('2027-09-01T09:00:00Z'));
      await changePrice(member, streaming, 10_99);
      omniva.clock.setTo(new Date('2028-03-02T09:00:00Z'));
      await changePrice(member, streaming, 11_99);
      const history = await priceHistoryOf(member, streaming);

      expect(history.currency).toBe('EUR');
      expect(history.prices).toEqual([
        { since: '2027-03-01T09:00:00.000Z', amount: { minorUnits: 9_99, currency: 'EUR' } },
        { since: '2027-09-01T09:00:00.000Z', amount: { minorUnits: 10_99, currency: 'EUR' } },
        { since: '2028-03-02T09:00:00.000Z', amount: { minorUnits: 11_99, currency: 'EUR' } },
      ]);
      // A year before 2 March 2028 the price was 9.99; it is 11.99 now.
      expect(history.yearOnYear).toEqual({
        from: { minorUnits: 9_99, currency: 'EUR' },
        to: { minorUnits: 11_99, currency: 'EUR' },
        percent: 20,
      });
    });

    it('has no year-on-year change for a price that has not been known for a year', async () => {
      const member = await newMember('EUR');
      const streaming = await newRecord(
        member,
        'subscription',
        'Streaming',
        { cost: 9_99, currency: 'EUR', renewsOn: '2027-03-15' },
        MONTHLY,
      );
      omniva.clock.setTo(new Date('2027-04-01T09:00:00Z'));
      await changePrice(member, streaming, 10_99);

      const history = await priceHistoryOf(member, streaming);

      expect(history.prices).toHaveLength(2);
      expect(history.yearOnYear).toBeNull();
    });

    it('has an empty history for a record that never had a price', async () => {
      const member = await newMember('EUR');
      const netflix = await newRecord(member, 'subscription', 'Netflix');

      expect(await priceHistoryOf(member, netflix)).toEqual({
        currency: null,
        prices: [],
        yearOnYear: null,
      });
    });

    it('is not found for a record that is not in the workspace', async () => {
      const member = await newMember();

      const { response } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/price-history',
        {
          params: {
            path: {
              workspaceId: member.workspaceId,
              recordId: '00000000-0000-4000-8000-000000000000',
            },
          },
        },
      );

      expect(response.status).toBe(404);
    });
  });

  describe('cancelling', () => {
    async function aSubscription(member: Member, fields: Record<string, string | number> = {}) {
      return newRecord(
        member,
        'subscription',
        'Streaming',
        {
          cost: 9_99,
          currency: 'EUR',
          renewsOn: '2027-03-15',
          howToCancel: 'Account page, then Membership, then Cancel. Keep the confirmation email.',
          ...fields,
        },
        MONTHLY,
      );
    }

    it('shows how to cancel from the user’s notes, creates a Task and marks it ending, not ended', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);

      const { data, response } = await startCancellation(member, streaming);

      expect(response.status).toBe(201);
      expect(data?.howToCancel).toBe(
        'Account page, then Membership, then Cancel. Keep the confirmation email.',
      );
      expect(data?.record).toMatchObject({ id: streaming, lifecycleState: 'ending' });
      expect(data?.task).toMatchObject({
        typeKey: 'task',
        title: 'Cancel Streaming',
        lifecycleState: 'open',
        fields: { dueOn: '2027-03-15' },
      });
    });

    it('links the Task to the subscription so each leads to the record', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);

      const { data } = await startCancellation(member, streaming);
      const { data: links } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/links',
        { params: { path: { workspaceId: member.workspaceId, recordId: streaming } } },
      );

      expect(links?.links.map(({ record }) => record.id)).toContain(data?.task.id);
    });

    it('says plainly when the user has no note on how to cancel', async () => {
      const member = await newMember('EUR');
      const streaming = await newRecord(member, 'subscription', 'Gym', {
        cost: 20_00,
        currency: 'EUR',
      });

      const { data } = await startCancellation(member, streaming);

      expect(data?.howToCancel).toBeNull();
      expect(data?.task.title).toBe('Cancel Gym');
      expect(data?.task.fields).not.toHaveProperty('dueOn');
    });

    it('keeps counting an ending subscription until the user confirms it ended', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);

      await startCancellation(member, streaming);
      const whileEnding = await recurringOf(member);
      await confirmCancellation(member, streaming);
      const afterwards = await recurringOf(member);

      expect(whileEnding.items).toMatchObject([{ title: 'Streaming', lifecycleState: 'ending' }]);
      expect(whileEnding.monthly.converted).toEqual({ minorUnits: 9_99, currency: 'EUR' });
      expect(afterwards.items).toEqual([]);
    });

    it('never ends or renews it on its own: the renewal day passes and it is still ending', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);
      await startCancellation(member, streaming);

      omniva.clock.setTo(new Date('2027-04-20T09:00:00Z'));
      await omniva.passedDatesChecked();
      await omniva.recordChangesPassedOn();

      const record = await recordOf(member, streaming);
      expect(record.lifecycleState).toBe('ending');
      expect(record.fields.renewsOn).toBe('2027-03-15');
    });

    it('ends only when the user confirms, and then the Task is done', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);
      const { data: started } = await startCancellation(member, streaming);

      const { data, response } = await confirmCancellation(member, streaming);

      expect(response.status).toBe(200);
      expect(data?.lifecycleState).toBe('ended');
      expect((await recordOf(member, started?.task.id ?? '')).lifecycleState).toBe('done');
    });

    it('can be withdrawn, which puts the subscription back in use', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);
      await startCancellation(member, streaming);

      const { data, response } = await member.user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/withdraw',
        { params: { path: { workspaceId: member.workspaceId, recordId: streaming } } },
      );

      expect(response.status).toBe(200);
      expect(data?.lifecycleState).toBe('active');
    });

    it('refuses to confirm a cancellation that was never started', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);

      const { response } = await confirmCancellation(member, streaming);

      expect(response.status).toBe(409);
      expect((await recordOf(member, streaming)).lifecycleState).toBe('active');
    });

    it('refuses to start a cancellation twice, so no second Task is made', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);
      await startCancellation(member, streaming);

      const { response } = await startCancellation(member, streaming);

      expect(response.status).toBe(409);
      const { data } = await member.user.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId: member.workspaceId }, query: { module: 'productivity' } },
      });
      expect(data?.records.filter(({ typeKey }) => typeKey === 'task')).toHaveLength(1);
    });

    it('refuses a record that is not an Obligation', async () => {
      const member = await newMember('EUR');
      const car = await newRecord(member, 'vehicle', 'Car');

      const { response } = await startCancellation(member, car);

      expect(response.status).toBe(409);
    });

    it('writes the change to the subscription’s history, made by the user', async () => {
      const member = await newMember('EUR');
      const streaming = await aSubscription(member);
      await startCancellation(member, streaming);

      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/history',
        { params: { path: { workspaceId: member.workspaceId, recordId: streaming } } },
      );

      const change = data?.entries.find(({ changes }) =>
        changes.some(({ field }) => field === 'lifecycleState'),
      );
      expect(change).toMatchObject({
        action: 'updated',
        changes: [{ field: 'lifecycleState', before: 'active', after: 'ending' }],
      });
      expect(change?.actorUserId).toEqual(expect.any(String));
    });
  });

  describe('insurance that covers items and people', () => {
    function covers({ user, workspaceId }: Member, policyId: string, toRecordId: string) {
      return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: policyId } },
        body: { toRecordId, relationship: 'covers' },
      });
    }

    it('covers an item and a person, Me included, and each side shows it', async () => {
      const member = await newMember();
      const policy = await newRecord(member, 'insurance_policy', 'Family policy');
      const car = await newRecord(member, 'vehicle', 'Family car');
      const partner = await newRecord(member, 'person', 'Sam');

      await covers(member, policy, car);
      await covers(member, policy, member.mePersonId);
      await covers(member, policy, partner);
      const linksOf = async (recordId: string) =>
        (
          await member.user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
            params: { path: { workspaceId: member.workspaceId, recordId } },
          })
        ).data?.links ?? [];

      expect((await linksOf(policy)).map(({ record }) => record.id).sort()).toEqual(
        [car, member.mePersonId, partner].sort(),
      );
      expect(await linksOf(member.mePersonId)).toMatchObject([
        { relationship: 'covers', direction: 'incoming', record: { id: policy } },
      ]);
      expect(await linksOf(car)).toMatchObject([
        { relationship: 'covers', direction: 'incoming', record: { id: policy } },
      ]);
    });

    it('suggests, for a new policy, the people it might cover, Me first, and record things too', async () => {
      const member = await newMember();
      const laptop = await newRecord(member, 'electronics', 'Laptop');

      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/connection-suggestions',
        {
          params: {
            path: { workspaceId: member.workspaceId },
            query: { typeKey: 'insurance_policy' },
          },
        },
      );

      const people = data?.suggestions.find(({ ruleId }) => ruleId === 'insurance-covers-person');
      expect(people?.candidates.map(({ id }) => id)).toContain(member.mePersonId);
      expect(people).toMatchObject({ relationship: 'covers', newRecordIs: 'from' });
      const things = data?.suggestions.find(({ ruleId }) => ruleId === 'insurance-covers-item');
      expect(things?.candidates.map(({ id }) => id)).toContain(laptop);
    });
  });

  function startCancellation({ user, workspaceId }: Member, recordId: string) {
    return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/cancellation', {
      params: { path: { workspaceId, recordId } },
    });
  }

  function confirmCancellation({ user, workspaceId }: Member, recordId: string) {
    return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/confirm', {
      params: { path: { workspaceId, recordId } },
    });
  }
});
