import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedExchangeRates } from './support/scripted-exchange-rates.js';
import { forgetExchangeRates } from './support/exchange-rate-cache.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');

/** A loan or subscription renews by itself, so its payments come round on their own (spec D55). */
const MONTHLY = { rule: 'FREQ=MONTHLY', isAutoRenewing: true };

const CAR_LOAN = {
  lender: 'City Bank',
  amount: 1_500_000_00,
  monthlyPayment: 400_00,
  currency: 'EUR',
  startedOn: '2026-09-15',
  nextPaymentOn: '2027-03-15',
  endsOn: '2027-05-15',
};

/** Money records, projected costs and cost of ownership (spec H4, stories 107–111, ADR 0003). */
describe('money', () => {
  const rates = new ScriptedExchangeRates();
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    await forgetExchangeRates();
    omniva = await OmnivaHarness.start({ exchangeRates: rates });
    omniva.clock.setTo(TODAY);
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  function createRecord(
    typeKey: string,
    title: string,
    fields: Record<string, string | number> = {},
    recurrence?: { rule: string; isAutoRenewing: boolean },
  ) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields, ...(recurrence !== undefined && { recurrence }) },
    });
  }

  async function newRecord(
    typeKey: string,
    title: string,
    fields: Record<string, string | number>,
    recurrence?: { rule: string; isAutoRenewing: boolean },
  ): Promise<string> {
    const { data, error } = await createRecord(typeKey, title, fields, recurrence);
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  function costs(fromId: string, toId: string) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromId } },
      body: { toRecordId: toId, relationship: 'costs' },
    });
  }

  async function projectedMoneyOf(recordId: string) {
    const { data, response } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/projected-money',
      { params: { path: { workspaceId, recordId } } },
    );
    if (!data) throw new Error(`Projected money was refused: ${String(response.status)}`);
    return data.projected;
  }

  async function costOfOwnershipOf(recordId: string) {
    const { data, response } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
      { params: { path: { workspaceId, recordId } } },
    );
    if (!data) throw new Error(`The cost of ownership was refused: ${String(response.status)}`);
    return data;
  }

  function chooseMainCurrency(mainCurrency: string) {
    return me.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId } },
      body: { timeZone: 'UTC', quietHours: null, mainCurrency },
    });
  }

  describe('money records', () => {
    it('keeps an amount in whole minor units with its own currency', async () => {
      const { data, response } = await createRecord('cost', 'New tyres', {
        amount: 48_950,
        currency: 'EUR',
      });

      expect(response.status).toBe(201);
      expect(data?.fields).toMatchObject({ amount: 48_950, currency: 'EUR' });
    });

    it('refuses an amount that is not a whole number of minor units', async () => {
      const { response } = await createRecord('cost', 'Half a cent', {
        amount: 489.5,
        currency: 'EUR',
      });

      expect(response.status).toBe(400);
    });

    it('refuses a currency that is not an ISO 4217 code', async () => {
      const unknown = await createRecord('cost', 'Monopoly money', {
        amount: 100,
        currency: 'ZZZ',
      });
      const lowercase = await createRecord('cost', 'Lower case', { amount: 100, currency: 'eur' });

      expect(unknown.response.status).toBe(400);
      expect(lowercase.response.status).toBe(400);
    });

    it('refuses an amount that comes without its currency', async () => {
      const { response } = await createRecord('cost', 'Which currency?', { amount: 100 });

      expect(response.status).toBe(400);
    });

    it('has no paid state: a cost cannot say it was paid', async () => {
      const { response } = await createRecord('cost', 'Settled', {
        amount: 100,
        currency: 'EUR',
        paid: 'yes',
      });

      expect(response.status).toBe(400);
    });
  });

  describe('projected money from Obligations', () => {
    it('gives a loan a projected Money record for each cycle until its end date, in its own currency', async () => {
      const loan = await newRecord('loan', 'Car loan', CAR_LOAN, MONTHLY);

      const projected = await projectedMoneyOf(loan);

      expect(projected).toEqual([
        { on: '2027-03-15', amount: { minorUnits: 400_00, currency: 'EUR' } },
        { on: '2027-04-15', amount: { minorUnits: 400_00, currency: 'EUR' } },
        { on: '2027-05-15', amount: { minorUnits: 400_00, currency: 'EUR' } },
      ]);
    });

    it('projects a subscription’s cost for every cycle in the thirteen months ahead, never marked paid', async () => {
      const streaming = await newRecord(
        'subscription',
        'Streaming',
        { provider: 'Streamly', cost: 12_99, currency: 'USD', renewsOn: '2027-03-10' },
        MONTHLY,
      );

      const projected = await projectedMoneyOf(streaming);

      expect(projected).toHaveLength(13);
      expect(projected[0]).toEqual({
        on: '2027-03-10',
        amount: { minorUnits: 12_99, currency: 'USD' },
      });
      expect(JSON.stringify(projected)).not.toMatch(/paid/i);
    });

    it('projects a bill that does not repeat once', async () => {
      const bill = await newRecord('bill', 'Water bill', {
        biller: 'Aqua',
        amount: 61_50,
        currency: 'EUR',
        dueOn: '2027-04-02',
      });

      expect(await projectedMoneyOf(bill)).toEqual([
        { on: '2027-04-02', amount: { minorUnits: 61_50, currency: 'EUR' } },
      ]);
    });

    it('projects nothing for records that have no cycles to cost, or no cost yet', async () => {
      const car = await newRecord('vehicle', 'Hatchback', { make: 'Mini' });
      const unpriced = await newRecord(
        'subscription',
        'Gym',
        { provider: 'FitCo', renewsOn: '2027-03-10' },
        MONTHLY,
      );

      expect(await projectedMoneyOf(car)).toEqual([]);
      expect(await projectedMoneyOf(unpriced)).toEqual([]);
    });
  });

  describe('the cost of ownership of a record', () => {
    let car: string;

    beforeAll(async () => {
      await chooseMainCurrency('EUR');
      car = await newRecord('vehicle', 'Family car', { make: 'Volvo' });
      const purchase = await newRecord('cost', 'Purchase', { amount: 20_000_00, currency: 'EUR' });
      const repair = await newRecord('cost', 'New brakes', { amount: 350_00, currency: 'EUR' });
      const loan = await newRecord('loan', 'Family car loan', CAR_LOAN, MONTHLY);
      const holiday = await newRecord('cost', 'Holiday', { amount: 999_00, currency: 'EUR' });
      for (const cost of [purchase, repair, loan]) await costs(cost, car);
      // Only a cost that costs the record counts, not any record that is merely related to it.
      await me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: holiday } },
        body: { toRecordId: car, relationship: 'related_to' },
      });
    });

    it('adds what was recorded and what is projected, and keeps the two apart', async () => {
      const cost = await costOfOwnershipOf(car);

      expect(cost.mainCurrency).toBe('EUR');
      expect(cost.recorded.converted).toEqual({ minorUnits: 20_350_00, currency: 'EUR' });
      // Three payments of 400.00 fall before the loan ends; the principal is not a cost.
      expect(cost.projected.converted).toEqual({ minorUnits: 1_200_00, currency: 'EUR' });
            expect(cost.isApproximate).toBe(false);
    });

    it('states what it includes: each record that adds to it, and the days the projection covers', async () => {
      const cost = await costOfOwnershipOf(car);

      expect(cost.included).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ title: 'Purchase', kind: 'recorded', parts: 1 }),
          expect.objectContaining({ title: 'New brakes', kind: 'recorded', parts: 1 }),
          expect.objectContaining({ title: 'Family car loan', kind: 'projected', parts: 3 }),
        ]),
      );
      expect(cost.included).toHaveLength(3);
      // The projected parts are only the cycles in the thirteen months from today.
      expect(cost.projectedFrom).toBe('2027-03-01');
      expect(cost.projectedUntil).toBe('2028-04-01');
    });

    it('counts the purchase price of the item itself in so far, and the loan payments only in expected', async () => {
      const own = await newRecord('vehicle', 'Second car', {
        purchasePrice: 18_500_00,
        currency: 'EUR',
      });
      const loan = await newRecord('loan', 'Second car loan', CAR_LOAN, MONTHLY);
      await costs(loan, own);

      const cost = await costOfOwnershipOf(own);

      expect(cost.recorded.converted).toEqual({ minorUnits: 18_500_00, currency: 'EUR' });
      expect(cost.projected.converted?.minorUnits).toBeGreaterThan(0);
      expect(cost.included).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ recordId: own, kind: 'recorded', parts: 1 }),
          expect.objectContaining({ title: 'Second car loan', kind: 'projected' }),
        ]),
      );
      expect(cost).not.toHaveProperty('total');
    });

    it('counts the purchase price of every Type that names one, and ignores a record without it', async () => {
      for (const typeKey of ['electronics', 'appliance', 'furniture']) {
        const item = await newRecord(typeKey, `A ${typeKey}`, {
          purchasePrice: 250_00,
          currency: 'EUR',
        });
        const cost = await costOfOwnershipOf(item);
        expect(cost.recorded.converted).toEqual({ minorUnits: 250_00, currency: 'EUR' });
      }
    });

    it('is nothing for a record that nothing costs', async () => {
      const bike = await newRecord('vehicle', 'Bicycle', { make: 'Bianchi' });

      const cost = await costOfOwnershipOf(bike);

      expect(cost.recorded).toEqual({
        converted: { minorUnits: 0, currency: 'EUR' },
        unconverted: [],
      });
      expect(cost.included).toEqual([]);
    });

    it('keeps an amount in its own currency while no rate is known for it', async () => {
      const trip = await newRecord('cost', 'Swiss motorway', { amount: 40_00, currency: 'CHF' });
      await costs(trip, car);

      const cost = await costOfOwnershipOf(car);

      expect(cost.recorded.unconverted).toEqual([{ minorUnits: 40_00, currency: 'CHF' }]);
      expect(cost.recorded.unconverted).toEqual([{ minorUnits: 40_00, currency: 'CHF' }]);
      expect(cost.isApproximate).toBe(false);
    });

    it('converts another currency at a published rate, marks it approximate and names the rate', async () => {
      rates.publish({
        base: 'EUR',
        date: '2027-02-26',
        source: 'test-provider',
        rates: { USD: 1.25 },
      });
      await omniva.exchangeRatesRefreshed();
      const tyres = await newRecord('cost', 'Winter tyres', { amount: 500_00, currency: 'USD' });
      await costs(tyres, car);

      const cost = await costOfOwnershipOf(car);

      // 500.00 USD at 1.25 dollars to the euro is 400.00 EUR.
      expect(cost.recorded.converted).toEqual({ minorUnits: 20_750_00, currency: 'EUR' });
      expect(cost.isApproximate).toBe(true);
      expect(cost.conversions).toEqual([
        { from: 'USD', to: 'EUR', rate: 0.8, publishedOn: '2027-02-26', source: 'test-provider' },
      ]);
    });
  });

  describe('before a main currency is chosen', () => {
    it('converts nothing and shows each currency on its own', async () => {
      const visitor = await signedInUser(omniva);
      const other = (await currentSessionOf(visitor)).personalWorkspace.id;
      const create = async (
        typeKey: string,
        title: string,
        fields: Record<string, string | number>,
      ) => {
        const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
          params: { path: { workspaceId: other } },
          body: { typeKey, title, fields },
        });
        if (!data) throw new Error('The record was not created');
        return data.id;
      };
      const flat = await create('property', 'Flat', {});
      const fee = await create('cost', 'Agency fee', { amount: 900_00, currency: 'GBP' });
      await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId: other, recordId: fee } },
        body: { toRecordId: flat, relationship: 'costs' },
      });

      const { data } = await visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
        { params: { path: { workspaceId: other, recordId: flat } } },
      );

      expect(data?.mainCurrency).toBeNull();
      expect(data?.recorded.converted).toBeNull();
      expect(data?.recorded.unconverted).toEqual([{ minorUnits: 900_00, currency: 'GBP' }]);
    });
  });

  describe('exchange rates', () => {
    it('are cached in Redis with an expiry, and hold nothing of any user', async () => {
      rates.publish({
        base: 'EUR',
        date: '2027-02-26',
        source: 'test-provider',
        rates: { USD: 1.25 },
      });
      await omniva.exchangeRatesRefreshed();

      const cached = await omniva.cachedExchangeRates();

      expect(cached.secondsToLive).toBeGreaterThan(0);
      expect(cached.text).not.toMatch(/@|Family car|Purchase/);
    });

    it('keep serving the last published rates when the provider fails', async () => {
      rates.publish({
        base: 'EUR',
        date: '2027-02-26',
        source: 'test-provider',
        rates: { USD: 1.25 },
      });
      await omniva.exchangeRatesRefreshed();
      rates.fail();

      await expect(omniva.exchangeRatesRefreshed()).rejects.toThrow();

      expect((await omniva.cachedExchangeRates()).text).toContain('2027-02-26');
    });
  });
});

/** Redis is disposable (ADR 0020): without it Omniva still answers, just without conversions. */
describe('money while Redis is away', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      environment: { REDIS_URL: 'redis://127.0.0.1:1' },
      exchangeRates: new ScriptedExchangeRates(),
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('still shows the cost of ownership, with amounts in other currencies left unconverted', async () => {
    const visitor = await signedInUser(omniva);
    const workspaceId = (await currentSessionOf(visitor)).personalWorkspace.id;
    await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId } },
      body: { timeZone: 'UTC', quietHours: null, mainCurrency: 'EUR' },
    });
    const { data: car } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title: 'Car', fields: {} },
    });
    const { data: tyres } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'cost', title: 'Tyres', fields: { amount: 500_00, currency: 'USD' } },
    });
    await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: tyres?.id ?? '' } },
      body: { toRecordId: car?.id ?? '', relationship: 'costs' },
    });

    const { data, response } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
      { params: { path: { workspaceId, recordId: car?.id ?? '' } } },
    );

    expect(response.status).toBe(200);
    expect(data?.recorded.unconverted).toEqual([{ minorUnits: 500_00, currency: 'USD' }]);
  });
});

describe('exchange rates when the worker starts', () => {
  it('fetches them at once when the cache is cold, so conversions never wait for the daily job', async () => {
    await forgetExchangeRates();
    const provider = new ScriptedExchangeRates();
    provider.publish({
      base: 'EUR',
      date: '2027-02-26',
      source: 'test-provider',
      rates: { USD: 1.25 },
    });

    const omniva = await OmnivaHarness.start({ exchangeRates: provider });
    try {
      expect((await omniva.cachedExchangeRates()).text).toContain('2027-02-26');
    } finally {
      await omniva.stop();
    }
  });

  it('starts all the same when the provider is down', async () => {
    await forgetExchangeRates();

    const omniva = await OmnivaHarness.start({ exchangeRates: new ScriptedExchangeRates() });

    expect((await omniva.cachedExchangeRates()).text).toBe('');
    await omniva.stop();
  });
});
