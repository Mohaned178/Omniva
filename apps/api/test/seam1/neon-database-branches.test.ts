import { describe, expect, it } from 'vitest';
import { NeonDatabaseBranches } from '../../src/operations/restore-drill/neon-database-branches.js';

const API = 'https://console.neon.tech/api/v2';
const PROJECT = 'calm-river-123456';
const BRANCH = 'br-restore-drill-1';
const RESTORED_URL = 'postgresql://drill:secret@ep-drill.eu-central-1.aws.neon.tech/omniva';

interface Call {
  readonly method: string;
  readonly url: string;
  readonly body: unknown;
  readonly authorization: string | null;
}

/** Answers as Neon's API does, and keeps every call made to it. */
function scriptedNeon(operationStatuses: readonly string[]) {
  const calls: Call[] = [];
  const statuses = [...operationStatuses];
  const fetch: typeof globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : input.toString();
    const method = init?.method ?? 'GET';
    calls.push({
      method,
      url,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      authorization: new Headers(init?.headers).get('authorization'),
    });
    const json = (status: number, body: unknown) =>
      Promise.resolve(new Response(JSON.stringify(body), { status }));
    if (method === 'POST' && url.endsWith('/branches')) {
      return json(201, {
        branch: { id: BRANCH },
        operations: [{ id: 'op-1', status: 'running' }],
      });
    }
    if (url.includes('/operations/')) {
      return json(200, { operation: { id: 'op-1', status: statuses.shift() ?? 'finished' } });
    }
    if (url.includes('/connection_uri')) return json(200, { uri: RESTORED_URL });
    if (method === 'DELETE') return json(200, { branch: { id: BRANCH }, operations: [] });
    return json(404, { message: 'not found' });
  };
  return { fetch, calls };
}

function branchesWith(fetch: typeof globalThis.fetch) {
  return new NeonDatabaseBranches({
    apiKey: 'neon-test-key',
    projectId: PROJECT,
    databaseName: 'omniva',
    roleName: 'drill',
    fetch,
    pollIntervalMs: 1,
    timeoutMs: 1000,
  });
}

/** The restore drill's branches, on Neon (spec, Operations; ADR 0017). */
describe('Neon’s database branches', () => {
  it('restores the default branch to the moment asked for, once Neon has finished', async () => {
    const neon = scriptedNeon(['running', 'finished']);
    const point = new Date('2027-03-01T08:00:00.000Z');

    const restored = await branchesWith(neon.fetch).restoredTo(point);

    expect(restored.connectionString).toBe(RESTORED_URL);
    expect(neon.calls[0]).toEqual({
      method: 'POST',
      url: `${API}/projects/${PROJECT}/branches`,
      body: {
        branch: {
          name: 'restore-drill-2027-03-01T08-00-00Z',
          parent_timestamp: '2027-03-01T08:00:00Z',
        },
        endpoints: [{ type: 'read_write' }],
      },
      authorization: 'Bearer neon-test-key',
    });
    expect(neon.calls.filter(({ url }) => url.includes('/operations/op-1'))).toHaveLength(2);
    expect(neon.calls.at(-1)?.url).toBe(
      `${API}/projects/${PROJECT}/connection_uri?branch_id=${BRANCH}&database_name=omniva&role_name=drill`,
    );
  });

  it('throws the branch away', async () => {
    const neon = scriptedNeon([]);
    const restored = await branchesWith(neon.fetch).restoredTo(new Date());

    await restored.discard();

    expect(neon.calls.at(-1)).toMatchObject({
      method: 'DELETE',
      url: `${API}/projects/${PROJECT}/branches/${BRANCH}`,
    });
  });

  it('fails, and throws the branch away, when Neon cannot restore it', async () => {
    const neon = scriptedNeon(['failed']);

    await expect(branchesWith(neon.fetch).restoredTo(new Date())).rejects.toThrow(/failed/);

    expect(neon.calls.at(-1)).toMatchObject({ method: 'DELETE' });
  });

  it('fails when Neon refuses the moment, as one outside its history', async () => {
    const neon = scriptedNeon([]);
    const refusing: typeof globalThis.fetch = (input, init) =>
      init?.method === 'POST'
        ? Promise.resolve(new Response('{"message":"timestamp out of range"}', { status: 400 }))
        : neon.fetch(input, init);

    await expect(branchesWith(refusing).restoredTo(new Date())).rejects.toThrow(/400/);
  });
});
