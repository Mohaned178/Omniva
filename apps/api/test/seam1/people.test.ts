import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** The People directory, Me and the Holder of an Identity document (spec C38–C40). */
describe('people and holders', () => {
  let omniva: OmnivaHarness;
  let user: Visitor;
  let workspaceId: string;
  let mePersonId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    user = await signedInUser(omniva);
    const session = await currentSessionOf(user);
    workspaceId = session.personalWorkspace.id;
    mePersonId = session.personalWorkspace.mePersonId;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newRecord(typeKey: string, title: string) {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields: {} },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data.id;
  }

  function link(fromId: string, toId: string, relationship: 'involves' | 'covers') {
    return user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromId } },
      body: { toRecordId: toId, relationship },
    });
  }

  async function linksOf(recordId: string) {
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId } },
    });
    return data?.links ?? [];
  }

  it('lists Me with the people the user adds, in the People directory', async () => {
    const technician = await newRecord('person', 'Dana the technician');

    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId }, query: { module: 'social' } },
    });

    const ids = data?.records.filter((r) => r.typeKey === 'person').map((r) => r.id) ?? [];
    expect(ids).toEqual(expect.arrayContaining([mePersonId, technician]));
  });

  it('refuses to archive Me', async () => {
    const { response } = await user.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/archive',
      { params: { path: { workspaceId, recordId: mePersonId } } },
    );

    expect(response.status).toBe(409);
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId: mePersonId } },
    });
    expect(data?.isArchived).toBe(false);
  });

  it('archives another person', async () => {
    const person = await newRecord('person', 'Former landlord');

    const { response } = await user.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/archive',
      { params: { path: { workspaceId, recordId: person } } },
    );

    expect(response.status).toBe(200);
  });

  it('links any record to a person with involves, visible from both sides', async () => {
    const car = await newRecord('vehicle', 'Family car');
    const mechanic = await newRecord('person', 'Sam the mechanic');

    const created = await link(car, mechanic, 'involves');

    expect(created.response.status).toBe(201);
    expect(
      (await linksOf(mechanic)).map((l) => [l.relationship, l.direction, l.record.id]),
    ).toEqual([['involves', 'incoming', car]]);
  });

  it('sets the Holder of an identity document and shows it as the one person it involves', async () => {
    const passport = await newRecord('passport', 'My passport');
    const first = await newRecord('person', 'First holder');
    const second = await newRecord('person', 'Second holder');

    await link(passport, first, 'involves');
    const replaced = await link(passport, second, 'involves');

    expect(replaced.response.status).toBe(201);
    const holders = (await linksOf(passport)).filter((l) => l.relationship === 'involves');
    expect(holders.map((l) => l.record.id)).toEqual([second]);
    expect(await linksOf(first)).toEqual([]);
  });

  it('lets other records involve several people', async () => {
    const trip = await newRecord('vehicle', 'Shared car');
    const a = await newRecord('person', 'A');
    const b = await newRecord('person', 'B');

    await link(trip, a, 'involves');
    await link(trip, b, 'involves');

    expect(await linksOf(trip)).toHaveLength(2);
  });
});
