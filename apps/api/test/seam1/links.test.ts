import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const RELATIONSHIPS = [
  'attached_to',
  'costs',
  'covers',
  'maintains',
  'located_at',
  'replaces',
  'involves',
  'part_of',
  'related_to',
] as const;

/** Links between records, and the suggestions made when a record is created (spec G78–G81, G84). */
describe('links between records', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newRecord(typeKey: string, title: string, user = me, ws = workspaceId) {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: ws } },
      body: { typeKey, title, fields: {} },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data.id;
  }

  async function link(fromId: string, toId: string, relationship: string, user = me) {
    return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromId } },
      body: { toRecordId: toId, relationship: relationship as 'covers' },
    });
  }

  async function linksOf(recordId: string) {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId } },
    });
    return data?.links ?? [];
  }

  it('shows a link from both sides: the policy covers the car, the car is covered by the policy', async () => {
    const car = await newRecord('vehicle', 'Family car');
    const policy = await newRecord('insurance_policy', 'Car insurance');

    const created = await link(policy, car, 'covers');

    expect(created.response.status).toBe(201);
    expect(await linksOf(policy)).toEqual([
      {
        id: created.data?.id,
        relationship: 'covers',
        direction: 'outgoing',
        record: { id: car, title: 'Family car', typeKey: 'vehicle' },
      },
    ]);
    expect(await linksOf(car)).toEqual([
      {
        id: created.data?.id,
        relationship: 'covers',
        direction: 'incoming',
        record: { id: policy, title: 'Car insurance', typeKey: 'insurance_policy' },
      },
    ]);
  });

  it.each(RELATIONSHIPS)('links records by the relationship %s', async (relationship) => {
    const from = await newRecord('task', 'From');
    const to = await newRecord('task', 'To');

    const created = await link(from, to, relationship);

    expect(created.response.status).toBe(201);
    expect((await linksOf(to)).map((entry) => entry.relationship)).toEqual([relationship]);
  });

  it('refuses a relationship outside the MVP’s nine', async () => {
    const from = await newRecord('task', 'From');
    const to = await newRecord('task', 'To');

    const created = await link(from, to, 'results_in');

    expect(created.response.status).toBe(400);
  });

  it('keeps one link when the same link is made twice, and notes it once', async () => {
    const car = await newRecord('vehicle', 'Second car');
    const policy = await newRecord('insurance_policy', 'Second policy');

    const first = await link(policy, car, 'covers');
    const again = await link(policy, car, 'covers');

    expect(again.data?.id).toBe(first.data?.id);
    expect(await linksOf(car)).toHaveLength(1);
    const { data: history } = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId: car } } },
    );
    expect(history?.entries.map(({ action }) => action)).toEqual(['created', 'linked']);
  });

  it('allows two relationships between the same two records', async () => {
    const car = await newRecord('vehicle', 'Third car');
    const invoice = await newRecord('receipt_or_invoice', 'Repair invoice');

    await link(invoice, car, 'attached_to');
    await link(invoice, car, 'costs');

    expect((await linksOf(car)).map(({ relationship }) => relationship).sort()).toEqual([
      'attached_to',
      'costs',
    ]);
  });

  it('refuses to link a record to itself', async () => {
    const car = await newRecord('vehicle', 'Lonely car');

    const created = await link(car, car, 'related_to');

    expect(created.response.status).toBe(400);
    expect(await linksOf(car)).toEqual([]);
  });

  it('notes the link on the history of both records', async () => {
    const car = await newRecord('vehicle', 'Historic car');
    const policy = await newRecord('insurance_policy', 'Historic policy');

    await link(policy, car, 'covers');

    for (const recordId of [car, policy]) {
      const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
        params: { path: { workspaceId, recordId } },
      });
      expect(data?.entries.map(({ action }) => action)).toEqual(['created', 'linked']);
    }
  });

  it('removes a link from both sides and notes it', async () => {
    const car = await newRecord('vehicle', 'Sold car');
    const policy = await newRecord('insurance_policy', 'Old policy');
    const created = await link(policy, car, 'covers');

    const removed = await me.api.DELETE(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links/{linkId}',
      { params: { path: { workspaceId, recordId: car, linkId: created.data?.id ?? '' } } },
    );

    expect(removed.response.status).toBe(204);
    expect(await linksOf(car)).toEqual([]);
    expect(await linksOf(policy)).toEqual([]);
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
      params: { path: { workspaceId, recordId: policy } },
    });
    expect(data?.entries.map(({ action }) => action)).toEqual(['created', 'linked', 'unlinked']);
  });

  it('refuses to remove a link through a record it does not join, and keeps it', async () => {
    const car = await newRecord('vehicle', 'Kept car');
    const policy = await newRecord('insurance_policy', 'Kept policy');
    const bystander = await newRecord('task', 'Unrelated task');
    const created = await link(policy, car, 'covers');

    const removed = await me.api.DELETE(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links/{linkId}',
      { params: { path: { workspaceId, recordId: bystander, linkId: created.data?.id ?? '' } } },
    );

    expect(removed.response.status).toBe(404);
    expect(await linksOf(car)).toHaveLength(1);
  });

  it('keeps links on an archived record', async () => {
    const car = await newRecord('vehicle', 'Archived car');
    const policy = await newRecord('insurance_policy', 'Archived policy');
    await link(policy, car, 'covers');

    await me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId, recordId: car } },
    });

    expect(await linksOf(car)).toHaveLength(1);
  });

  describe('across workspaces', () => {
    it('refuses to link to a record in another workspace, and tells nothing about it', async () => {
      const stranger = await signedInUser(omniva);
      const strangerWorkspace = (await currentSessionOf(stranger)).personalWorkspace.id;
      const theirs = await newRecord('vehicle', 'Their car', stranger, strangerWorkspace);
      const mine = await newRecord('insurance_policy', 'My policy');

      const toTheirs = await link(mine, theirs, 'covers');
      const notThere = await link(mine, randomUUID(), 'covers');

      expect(toTheirs.response.status).toBe(404);
      expect(toTheirs.error).toEqual(notThere.error);
      expect(await linksOf(mine)).toEqual([]);
    });
  });

  describe('connection suggestions at creation', () => {
    async function suggestionsFor(typeKey: string) {
      const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/connection-suggestions', {
        params: { path: { workspaceId }, query: { typeKey } },
      });
      return data?.suggestions ?? [];
    }

    it('suggests the cars a new insurance policy might cover, and says why', async () => {
      const owner = await signedInUser(omniva);
      const ws = (await currentSessionOf(owner)).personalWorkspace.id;
      const car = await newRecord('vehicle', 'Suggested car', owner, ws);
      const { data } = await owner.api.GET('/v1/workspaces/{workspaceId}/connection-suggestions', {
        params: { path: { workspaceId: ws }, query: { typeKey: 'insurance_policy' } },
      });

      expect(data?.suggestions).toContainEqual({
        ruleId: 'insurance-covers-vehicle',
        relationship: 'covers',
        newRecordIs: 'from',
        candidates: [{ id: car, title: 'Suggested car', typeKey: 'vehicle' }],
      });
    });

    it('suggests a subscription or another commitment for a new receipt, as well as an item', async () => {
      const owner = await signedInUser(omniva);
      const ws = (await currentSessionOf(owner)).personalWorkspace.id;
      const loan = await newRecord('loan', 'Car loan', owner, ws);
      const trial = await newRecord('free_trial', 'Disney+ trial', owner, ws);
      const { data } = await owner.api.GET('/v1/workspaces/{workspaceId}/connection-suggestions', {
        params: { path: { workspaceId: ws }, query: { typeKey: 'receipt_or_invoice' } },
      });

      const commitments = data?.suggestions.find(
        ({ ruleId }) => ruleId === 'document-attached-to-commitment',
      );
      expect(commitments?.relationship).toBe('attached_to');
      expect(commitments?.newRecordIs).toBe('from');
      expect(commitments?.candidates).toEqual(
        expect.arrayContaining([
          { id: loan, title: 'Car loan', typeKey: 'loan' },
          { id: trial, title: 'Disney+ trial', typeKey: 'free_trial' },
        ]),
      );
    });

    it('suggests a new car’s existing policy the other way round', async () => {
      const owner = await signedInUser(omniva);
      const ws = (await currentSessionOf(owner)).personalWorkspace.id;
      const policy = await newRecord('insurance_policy', 'Existing policy', owner, ws);
      const { data } = await owner.api.GET('/v1/workspaces/{workspaceId}/connection-suggestions', {
        params: { path: { workspaceId: ws }, query: { typeKey: 'vehicle' } },
      });

      expect(data?.suggestions).toContainEqual({
        ruleId: 'vehicle-covered-by-insurance',
        relationship: 'covers',
        newRecordIs: 'to',
        candidates: [{ id: policy, title: 'Existing policy', typeKey: 'insurance_policy' }],
      });
    });

    it('suggests no car when none fits, and leaves archived records out', async () => {
      const owner = await signedInUser(omniva);
      const ws = (await currentSessionOf(owner)).personalWorkspace.id;
      const { data: before } = await owner.api.GET(
        '/v1/workspaces/{workspaceId}/connection-suggestions',
        { params: { path: { workspaceId: ws }, query: { typeKey: 'insurance_policy' } } },
      );
      const car = await newRecord('vehicle', 'Put-away car', owner, ws);
      await owner.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
        params: { path: { workspaceId: ws, recordId: car } },
      });
      const { data: after } = await owner.api.GET(
        '/v1/workspaces/{workspaceId}/connection-suggestions',
        { params: { path: { workspaceId: ws }, query: { typeKey: 'insurance_policy' } } },
      );

      const carsIn = (list: typeof before) =>
        list?.suggestions.find(({ ruleId }) => ruleId === 'insurance-covers-vehicle');
      expect(carsIn(before)).toBeUndefined();
      expect(carsIn(after)).toBeUndefined();
    });

    it('creates no link by itself', async () => {
      await newRecord('vehicle', 'Untouched car');
      const policy = await newRecord('insurance_policy', 'Untouched policy');

      await suggestionsFor('insurance_policy');

      expect(await linksOf(policy)).toEqual([]);
    });

    it('suggests nothing for a Type no rule names', async () => {
      expect(await suggestionsFor('task')).toEqual([]);
    });
  });
});
