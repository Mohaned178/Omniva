import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly workspaceId: string;
}

/** The Overview and the calendar read the one Key-date collection (spec I124–I126). */
describe('Overview and calendar', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, workspaceId: session.personalWorkspace.id };
  }

  async function create(
    { visitor, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string>,
    recurrence?: { readonly rule: string },
  ): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields, ...(recurrence !== undefined && { recurrence }) },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  async function archive({ visitor, workspaceId }: Member, recordId: string): Promise<void> {
    await visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId, recordId } },
    });
    await omniva.recordChangesPassedOn();
  }

  async function overviewOf({ visitor, workspaceId }: Member) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/overview', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('The Overview was not returned');
    return data;
  }

  async function calendarOf(
    { visitor, workspaceId }: Member,
    query: { from: string; to: string; module?: 'travel'; typeKey?: string },
  ) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/calendar', {
      params: { path: { workspaceId }, query },
    });
    if (!data) throw new Error('The calendar was not returned');
    return data.entries;
  }

  it('puts what needs attention first: upcoming dates, overdue tasks, expiring items and missing dates', async () => {
    const member = await newMember();
    const car = await create(member, 'vehicle', 'Family car', {
      registrationExpiresOn: '2027-03-10',
    });
    const task = await create(member, 'task', 'File the return', { dueOn: '2027-02-20' });
    const passport = await create(member, 'document', 'Passport', { expiresOn: '2027-04-01' });
    const trip = await create(member, 'trip', 'Summer trip', { startsOn: 'missing' });
    await create(member, 'task', 'Not due yet', { dueOn: '2027-03-20' });
    await create(member, 'document', 'Old lease', { expiresOn: '2029-01-01' });

    const { attention } = await overviewOf(member);

    expect(attention.upcoming.map(({ recordId }) => recordId)).toContain(car);
    expect(attention.overdueTasks).toEqual([
      expect.objectContaining({ recordId: task, date: '2027-02-20', daysOverdue: 9 }),
    ]);
    expect(attention.expiring).toEqual([
      expect.objectContaining({ recordId: passport, date: '2027-04-01', daysUntil: 31 }),
    ]);
    expect(attention.missing.map(({ recordId }) => recordId)).toEqual([trip]);
  });

  it('leaves an archived task out of the overdue ones', async () => {
    const member = await newMember();
    const chore = await create(member, 'task', 'Archived chore', { dueOn: '2027-02-01' });
    await archive(member, chore);

    expect((await overviewOf(member)).attention.overdueTasks).toEqual([]);
  });

  it('shows a card only for each area the workspace has used', async () => {
    const member = await newMember();
    expect((await overviewOf(member)).areas).toEqual([]);

    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    await create(member, 'vehicle', 'Second car', {});
    await create(member, 'task', 'File the return', { dueOn: '2027-03-04' });

    const { areas } = await overviewOf(member);

    expect(
      areas.map(({ module, recordCount, isHidden }) => ({ module, recordCount, isHidden })),
    ).toEqual([
      { module: 'productivity', recordCount: 1, isHidden: false },
      { module: 'assets', recordCount: 2, isHidden: false },
    ]);
    expect(areas[1]?.nextKeyDate).toEqual(
      expect.objectContaining({ recordTitle: 'Family car', date: '2027-03-10', daysUntil: 9 }),
    );
  });

  it('keeps the order and the hiding of area cards the user chose', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', {});
    await create(member, 'task', 'File the return', {});

    const { response } = await member.visitor.api.PUT(
      '/v1/workspaces/{workspaceId}/overview/area-cards',
      {
        params: { path: { workspaceId: member.workspaceId } },
        body: {
          areas: [
            { module: 'productivity', isHidden: false },
            { module: 'assets', isHidden: true },
          ],
        },
      },
    );

    expect(response.status).toBe(200);
    expect(
      (await overviewOf(member)).areas.map(({ module, isHidden }) => [module, isHidden]),
    ).toEqual([
      ['productivity', false],
      ['assets', true],
    ]);
  });

  it('puts the areas the user did not name after the ones they did', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', {});
    await create(member, 'task', 'File the return', {});
    await member.visitor.api.PUT('/v1/workspaces/{workspaceId}/overview/area-cards', {
      params: { path: { workspaceId: member.workspaceId } },
      body: { areas: [{ module: 'assets', isHidden: true }] },
    });

    expect(
      (await overviewOf(member)).areas.map(({ module, isHidden }) => [module, isHidden]),
    ).toEqual([
      ['assets', true],
      ['productivity', false],
    ]);
  });

  it('lists the latest changes to records, newest first', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', {});
    omniva.clock.setTo(new Date('2027-03-01T10:00:00.000Z'));
    await create(member, 'task', 'File the return', {});

    const { recentChanges } = await overviewOf(member);

    expect(
      recentChanges.map(({ recordTitle, action }) => [recordTitle, action]),
    ).toEqual([
      ['File the return', 'created'],
      ['Family car', 'created'],
    ]);
  });

  it('shows Events and Key dates together, each kept apart by its kind', async () => {
    const member = await newMember();
    const booking = await create(member, 'booking', 'Flight to Berlin', {
      startsAt: '2027-03-12T10:00+01:00[Europe/Berlin]',
    });
    const car = await create(member, 'vehicle', 'Family car', {
      registrationExpiresOn: '2027-03-10',
    });
    await create(member, 'vehicle', 'Too far away', { registrationExpiresOn: '2027-09-10' });

    const entries = await calendarOf(member, { from: '2027-03-01', to: '2027-03-31' });

    expect(entries.map(({ recordId, kind, date }) => ({ recordId, kind, date }))).toEqual([
      { recordId: car, kind: 'keyDate', date: '2027-03-10' },
      { recordId: booking, kind: 'event', date: '2027-03-12' },
    ]);
    expect(entries[1]).toMatchObject({
      startsAt: '2027-03-12T09:00:00.000Z',
      timeZone: 'Europe/Berlin',
    });
  });

  it('shows every occurrence of a recurring task in the range', async () => {
    const member = await newMember();
    const task = await create(
      member,
      'task',
      'Water the plants',
      { dueOn: '2027-03-03' },
      { rule: 'FREQ=WEEKLY' },
    );

    const entries = await calendarOf(member, { from: '2027-03-01', to: '2027-03-20' });

    expect(entries.filter(({ recordId }) => recordId === task).map(({ date }) => date)).toEqual([
      '2027-03-03',
      '2027-03-10',
      '2027-03-17',
    ]);
  });

  it('narrows the calendar to a module or a Type, leaving archived records out', async () => {
    const member = await newMember();
    const booking = await create(member, 'booking', 'Flight to Berlin', {
      startsAt: '2027-03-12T10:00+01:00[Europe/Berlin]',
    });
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    const gone = await create(member, 'booking', 'Cancelled flight', {
      startsAt: '2027-03-14T10:00+01:00[Europe/Berlin]',
    });
    await archive(member, gone);
    const range = { from: '2027-03-01', to: '2027-03-31' };

    const inTravel = await calendarOf(member, { ...range, module: 'travel' });
    const ofVehicles = await calendarOf(member, { ...range, typeKey: 'vehicle' });

    expect(inTravel.map(({ recordId }) => recordId)).toEqual([booking]);
    expect(ofVehicles.map(({ typeKey }) => typeKey)).toEqual(['vehicle']);
  });

  it('refuses a calendar that ends before it starts or covers more than a year and a quarter', async () => {
    const member = await newMember();
    const ask = (query: { from: string; to: string }) =>
      member.visitor.api.GET('/v1/workspaces/{workspaceId}/calendar', {
        params: { path: { workspaceId: member.workspaceId }, query },
      });

    expect((await ask({ from: '2027-03-31', to: '2027-03-01' })).response.status).toBe(400);
    expect((await ask({ from: '2027-01-01', to: '2029-01-01' })).response.status).toBe(400);
  });
});
