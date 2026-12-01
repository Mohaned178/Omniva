import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';

/** The user's time zone and quiet hours (spec D41, D50; GLOSSARY.md, Time zone, Quiet hours). */
describe('Workspace settings', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newUser() {
    const visitor = await signedInUser(omniva);
    const { personalWorkspace } = await currentSessionOf(visitor);
    const params = { path: { workspaceId: personalWorkspace.id } };
    return { visitor, params };
  }

  it('starts with no time zone chosen and quiet at night, from 22:00 to 07:00', async () => {
    const { visitor, params } = await newUser();

    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/settings', { params });

    expect(data).toEqual({
      timeZone: null,
      quietHours: { startsAt: '22:00', endsAt: '07:00' },
      mainCurrency: null,
    });
  });

  it('keeps the time zone and quiet hours the user chooses, or none at all', async () => {
    const { visitor, params } = await newUser();

    const chosen = { timeZone: 'Asia/Tokyo', quietHours: { startsAt: '23:30', endsAt: '06:15' } };
    const { data: saved } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params,
      body: chosen,
    });
    const { data: read } = await visitor.api.GET('/v1/workspaces/{workspaceId}/settings', {
      params,
    });
    const { data: noQuietHours } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params,
      body: { timeZone: 'Asia/Tokyo', quietHours: null },
    });

    expect(saved).toEqual({ ...chosen, mainCurrency: null });
    expect(read).toEqual({ ...chosen, mainCurrency: null });
    expect(noQuietHours).toEqual({ timeZone: 'Asia/Tokyo', quietHours: null, mainCurrency: null });
  });

  it('keeps the main currency the user chooses, and leaves it alone when other settings change', async () => {
    const { visitor, params } = await newUser();

    const { data: chosen } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params,
      body: { timeZone: 'Europe/Berlin', quietHours: null, mainCurrency: 'EUR' },
    });
    const { data: afterOtherChange } = await visitor.api.PUT(
      '/v1/workspaces/{workspaceId}/settings',
      {
        params,
        body: { timeZone: 'Asia/Tokyo', quietHours: null },
      },
    );

    expect(chosen?.mainCurrency).toBe('EUR');
    expect(afterOtherChange?.mainCurrency).toBe('EUR');
  });

  it('refuses a main currency that is not an ISO 4217 code', async () => {
    const { visitor, params } = await newUser();

    const { response } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params,
      body: { timeZone: 'UTC', quietHours: null, mainCurrency: 'euro' },
    });

    expect(response.status).toBe(400);
  });

  it.each([
    ['a time zone that does not exist', { timeZone: 'Mars/Olympus_Mons', quietHours: null }],
    [
      'quiet hours that start when they end',
      { timeZone: 'UTC', quietHours: { startsAt: '07:00', endsAt: '07:00' } },
    ],
    [
      'quiet hours longer than sixteen hours, which would leave a day too little time to notify',
      { timeZone: 'UTC', quietHours: { startsAt: '07:00', endsAt: '06:00' } },
    ],
    [
      'a time of day past midnight',
      { timeZone: 'UTC', quietHours: { startsAt: '24:00', endsAt: '07:00' } },
    ],
  ])('refuses %s, keeping the settings as they were', async (_case, body) => {
    const { visitor, params } = await newUser();
    const { data: before } = await visitor.api.GET('/v1/workspaces/{workspaceId}/settings', {
      params,
    });

    const { response } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params,
      body,
    });
    const { data: after } = await visitor.api.GET('/v1/workspaces/{workspaceId}/settings', {
      params,
    });

    expect(response.status).toBe(400);
    expect(after).toEqual(before);
  });
});
