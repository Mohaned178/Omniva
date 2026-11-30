import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');

/** Money records, projected costs and cost of ownership (spec H4, stories 107–111, ADR 0003). */
describe('money', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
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
  ) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields },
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
      const unknown = await createRecord('cost', 'Monopoly money', { amount: 100, currency: 'ZZZ' });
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
});
