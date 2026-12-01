import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

interface Member {
  readonly user: Visitor;
  readonly workspaceId: string;
}

/** Home: what an item is possibly covered by, and where cover overlaps (spec H5 112–114, G82–G83). */
describe('home and coverage', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    const user = await signedInUser(omniva);
    const { personalWorkspace } = await currentSessionOf(user);
    return { user, workspaceId: personalWorkspace.id };
  }

  async function newRecord(
    { user, workspaceId }: Member,
    typeKey: string,
    title: string,
  ): Promise<string> {
    const { data, error } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields: {} },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  async function link(
    { user, workspaceId }: Member,
    fromRecordId: string,
    relationship: 'covers' | 'located_at' | 'costs',
    toRecordId: string,
  ): Promise<void> {
    const { error } = await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromRecordId } },
      body: { toRecordId, relationship },
    });
    if (error) throw new Error(`The link was not made: ${JSON.stringify(error)}`);
  }

  async function coverageOf({ user, workspaceId }: Member, recordId: string) {
    const { data, response } = await user.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/coverage',
      { params: { path: { workspaceId, recordId } } },
    );
    if (!data) throw new Error(`Coverage was refused: ${String(response.status)}`);
    return data;
  }

  /** A flat, a policy covering it, and a washing machine located at it. */
  async function aHomeWithAWasher(member: Member) {
    const flat = await newRecord(member, 'property', 'Flat');
    const homePolicy = await newRecord(member, 'insurance_policy', 'Home contents policy');
    const washer = await newRecord(member, 'appliance', 'Washing machine');
    await link(member, homePolicy, 'covers', flat);
    await link(member, washer, 'located_at', flat);
    return { flat, homePolicy, washer };
  }

  describe('possibly covered by', () => {
    it('names the policy that covers the property an item is located at, and the property it came through', async () => {
      const member = await newMember();
      const { flat, homePolicy, washer } = await aHomeWithAWasher(member);

      const coverage = await coverageOf(member, washer);

      expect(coverage.possiblyCoveredBy).toEqual([
        {
          policy: { id: homePolicy, title: 'Home contents policy' },
          property: { id: flat, title: 'Flat' },
        },
      ]);
      expect(coverage.overlappingCover).toEqual([]);
    });

    it('says nothing for an item that is located nowhere', async () => {
      const member = await newMember();
      const flat = await newRecord(member, 'property', 'Flat');
      const homePolicy = await newRecord(member, 'insurance_policy', 'Home policy');
      const laptop = await newRecord(member, 'electronics', 'Laptop');
      await link(member, homePolicy, 'covers', flat);

      expect((await coverageOf(member, laptop)).possiblyCoveredBy).toEqual([]);
    });

    it('is not stored: removing the link takes it away at once', async () => {
      const member = await newMember();
      const { homePolicy, flat, washer } = await aHomeWithAWasher(member);
      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/links',
        { params: { path: { workspaceId: member.workspaceId, recordId: homePolicy } } },
      );
      const coversFlat = data?.links.find(({ record }) => record.id === flat);
      await member.user.api.DELETE(
        '/v1/workspaces/{workspaceId}/records/{recordId}/links/{linkId}',
        {
          params: {
            path: {
              workspaceId: member.workspaceId,
              recordId: homePolicy,
              linkId: coversFlat?.id ?? '',
            },
          },
        },
      );

      expect((await coverageOf(member, washer)).possiblyCoveredBy).toEqual([]);
    });

    it('is nothing once the policy is archived', async () => {
      const member = await newMember();
      const { homePolicy, washer } = await aHomeWithAWasher(member);
      await member.user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
        params: { path: { workspaceId: member.workspaceId, recordId: homePolicy } },
      });

      expect((await coverageOf(member, washer)).possiblyCoveredBy).toEqual([]);
    });

    it('is nothing once the user confirms the policy ended, but stays while it is only ending', async () => {
      const member = await newMember();
      const { homePolicy, washer } = await aHomeWithAWasher(member);
      const cancellation = {
        params: { path: { workspaceId: member.workspaceId, recordId: homePolicy } },
      };

      await member.user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation',
        cancellation,
      );
      expect((await coverageOf(member, washer)).possiblyCoveredBy).toHaveLength(1);

      await member.user.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation/confirm',
        cancellation,
      );
      expect((await coverageOf(member, washer)).possiblyCoveredBy).toEqual([]);
    });

    it('is not repeated for a policy that covers the item itself', async () => {
      const member = await newMember();
      const { homePolicy, washer } = await aHomeWithAWasher(member);
      await link(member, homePolicy, 'covers', washer);

      expect((await coverageOf(member, washer)).possiblyCoveredBy).toEqual([]);
    });
  });

  describe('overlapping cover', () => {
    it('names the policies when two cover the same item', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const comprehensive = await newRecord(member, 'insurance_policy', 'Comprehensive');
      const breakdown = await newRecord(member, 'insurance_policy', 'Breakdown cover');
      await link(member, comprehensive, 'covers', car);
      await link(member, breakdown, 'covers', car);

      const coverage = await coverageOf(member, car);

      expect(coverage.overlappingCover).toEqual([
        { id: comprehensive, title: 'Comprehensive' },
        { id: breakdown, title: 'Breakdown cover' },
      ]);
    });

    it('is nothing for one policy', async () => {
      const member = await newMember();
      const car = await newRecord(member, 'vehicle', 'Family car');
      const comprehensive = await newRecord(member, 'insurance_policy', 'Comprehensive');
      await link(member, comprehensive, 'covers', car);

      expect((await coverageOf(member, car)).overlappingCover).toEqual([]);
    });
  });

  it('says nothing about a record that does not exist in the workspace', async () => {
    const member = await newMember();

    const { response } = await member.user.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/coverage',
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

  describe('a home, its rent and utilities', () => {
    it('suggests, for new rent and a new utility, the property they are for', async () => {
      const member = await newMember();
      const flat = await newRecord(member, 'property', 'Flat');

      const suggestionsFor = async (typeKey: string) => {
        const { data } = await member.user.api.GET(
          '/v1/workspaces/{workspaceId}/connection-suggestions',
          { params: { path: { workspaceId: member.workspaceId }, query: { typeKey } } },
        );
        return data?.suggestions ?? [];
      };

      for (const typeKey of ['rent_or_mortgage', 'utility']) {
        const suggestion = (await suggestionsFor(typeKey)).find(({ candidates }) =>
          candidates.some(({ id }) => id === flat),
        );
        expect(suggestion, typeKey).toMatchObject({ relationship: 'costs', newRecordIs: 'from' });
      }
    });

    it('counts rent linked to the property in what the home costs, as projected money', async () => {
      const member = await newMember();
      const flat = await newRecord(member, 'property', 'Flat');
      const { data: rent } = await member.user.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId: member.workspaceId } },
        body: {
          typeKey: 'rent_or_mortgage',
          title: 'Flat rent',
          fields: { monthlyPayment: 950_00, currency: 'EUR', nextPaymentOn: '2027-03-01' },
          recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
        },
      });
      await link(member, rent?.id ?? '', 'costs', flat);

      const { data } = await member.user.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
        { params: { path: { workspaceId: member.workspaceId, recordId: flat } } },
      );

      expect(data?.included).toMatchObject([{ title: 'Flat rent', kind: 'projected' }]);
    });
  });
});
