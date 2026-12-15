import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const type = (name: string) => ({
  name,
  block: 'item' as const,
  homeModule: 'assets' as const,
  fields: [{ label: 'Frame size', kind: 'number' as const }],
});

/** A Type's name is unique among the workspace's Types and the built-in ones (story 31). */
describe('Custom Type names', () => {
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

  function create(name: string, visitor: Visitor = me, id: string = workspaceId) {
    return visitor.api.POST('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId: id } },
      body: type(name),
    });
  }

  async function customNames(visitor: Visitor = me, id: string = workspaceId) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId: id } },
    });
    return (data?.types ?? [])
      .filter(({ key }) => key.startsWith('custom_'))
      .map(({ name }) => name);
  }

  it('refuses a second Type with the name of one the workspace made', async () => {
    expect((await create('Camera')).response.status).toBe(201);

    const { response, error } = await create('Camera');

    expect(response.status).toBe(409);
    expect(error).toMatchObject({ code: 'TYPE_NAME_TAKEN' });
    expect(await customNames()).toEqual(['Camera']);
  });

  it('ignores case and surrounding spaces when it compares names', async () => {
    expect((await create('Telescope')).response.status).toBe(201);

    expect((await create('TELESCOPE')).response.status).toBe(409);
    expect((await create('  telescope  ')).response.status).toBe(409);
  });

  it('refuses the name of a built-in Type, in any case', async () => {
    for (const name of ['Passport', 'passport', 'Vehicle', 'Free trial', 'FREE TRIAL']) {
      const { response, error } = await create(name);
      expect(response.status, name).toBe(409);
      expect(error, name).toMatchObject({ code: 'TYPE_NAME_TAKEN' });
    }
    expect(await customNames()).not.toContain('Passport');
  });

  it('lets another workspace use a name this one has taken', async () => {
    const stranger = await signedInUser(omniva);
    const strangerWorkspace = (await currentSessionOf(stranger)).personalWorkspace.id;
    expect((await create('Kayak')).response.status).toBe(201);

    expect((await create('Kayak', stranger, strangerWorkspace)).response.status).toBe(201);
  });

  it('lets exactly one of many Types made at the same moment have the name', async () => {
    const attempts = await Promise.all(Array.from({ length: 25 }, () => create('Canoe')));

    const statuses = attempts.map(({ response }) => response.status);
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(attempts.length - 1);
    expect((await customNames()).filter((name) => name === 'Canoe')).toHaveLength(1);
  });
});
