import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withDatabaseAdmin } from './support/database-admin.js';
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

  it('names the area of each item on the attention list', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    await create(member, 'task', 'File the return', { dueOn: '2027-02-20' });
    await create(member, 'document', 'Passport', { expiresOn: '2027-04-01' });
    await create(member, 'trip', 'Summer trip', { startsOn: 'missing' });

    const { attention } = await overviewOf(member);

    expect(attention.upcoming.map(({ module }) => module)).toContain('assets');
    expect(attention.overdueTasks.map(({ module }) => module)).toEqual(['productivity']);
    expect(attention.expiring.map(({ module }) => module)).toEqual(['documents']);
    expect(attention.missing.map(({ module }) => module)).toEqual(['travel']);
  });

  describe('the decision', () => {
    async function subscribe(
      member: Member,
      title: string,
      renewsOn: string,
      fields: Record<string, string | number> = { cost: 15_99, currency: 'EUR' },
    ): Promise<string> {
      const { data, error } = await member.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/records',
        {
          params: { path: { workspaceId: member.workspaceId } },
          body: {
            typeKey: 'subscription',
            title,
            fields: { renewsOn, ...fields },
            recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
            reminderRules: [],
          },
        },
      );
      if (!data) throw new Error(`The subscription was not created: ${JSON.stringify(error)}`);
      await omniva.recordChangesPassedOn();
      return data.id;
    }

    function setReminder(
      { visitor, workspaceId }: Member,
      recordId: string,
      body: { readonly status: 'handled' | 'open'; readonly date: string },
    ) {
      return visitor.api.PUT(
        '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
        { params: { path: { workspaceId, recordId, fieldKey: 'renewsOn' } }, body },
      );
    }

    it('is nothing when nothing needs a decision', async () => {
      const member = await newMember();
      await subscribe(member, 'Far off', '2027-04-20');

      expect((await overviewOf(member)).decision).toBeNull();
    });

    it('asks about a renewal inside its window, with what a cycle is expected to cost', async () => {
      const member = await newMember();
      const netflix = await subscribe(member, 'Netflix', '2027-03-04');
      await subscribe(member, 'Spotify', '2027-03-20');

      const { decision, attention } = await overviewOf(member);

      expect(decision).toEqual({
        kind: 'renewal',
        recordId: netflix,
        recordTitle: 'Netflix',
        typeKey: 'subscription',
        module: 'subscriptions',
        fieldKey: 'renewsOn',
        date: '2027-03-04',
        daysUntil: 3,
        amount: { minorUnits: 15_99, currency: 'EUR' },
        cycle: { frequency: 'monthly', interval: 1 },
      });
      // The attention list is unchanged: the card is taken out of Coming up by the page.
      expect(attention.upcoming.map(({ recordId }) => recordId)).toContain(netflix);
    });

    it('puts the expected amount on the upcoming renewal, and on no other date', async () => {
      const member = await newMember();
      const netflix = await subscribe(member, 'Netflix', '2027-03-04');
      const car = await create(member, 'vehicle', 'Family car', {
        registrationExpiresOn: '2027-03-10',
      });

      const { attention } = await overviewOf(member);

      const amountOf = (id: string) =>
        attention.upcoming.find(({ recordId }) => recordId === id)?.amount;
      expect(amountOf(netflix)).toEqual({ minorUnits: 15_99, currency: 'EUR' });
      expect(amountOf(car)).toBeNull();
    });

    it('asks about a renewal again on its date at the latest, even for a snooze stored past it', async () => {
      const member = await newMember();
      const spotify = await subscribe(member, 'Spotify', '2027-03-10');
      // A snooze made before the rule, which the API no longer takes: to four days past the date.
      await withDatabaseAdmin((admin) =>
        admin.query(
          `INSERT INTO reminder_handling
             (id, workspace_id, record_id, field_key, occurs_on, status, snoozed_until, changed_at)
           VALUES (gen_random_uuid()::text, $1, $2, 'renewsOn', '2027-03-10',
                   'snoozed', '2027-03-14', now())`,
          [member.workspaceId, spotify],
        ),
      );

      omniva.clock.setTo(new Date('2027-03-09T09:00:00.000Z'));
      const theDayBefore = await overviewOf(member);
      omniva.clock.setTo(new Date('2027-03-10T09:00:00.000Z'));
      const onTheDate = await overviewOf(member);

      expect(theDayBefore.decision).toBeNull();
      expect(theDayBefore.attention.upcoming.map(({ recordId }) => recordId)).not.toContain(
        spotify,
      );
      expect(onTheDate.decision).toEqual(
        expect.objectContaining({ recordId: spotify, daysUntil: 0 }),
      );
    });

    it('offers the soonest of two renewals first, and the other once that one is handled', async () => {
      const member = await newMember();
      const later = await subscribe(member, 'Spotify', '2027-03-06');
      const sooner = await subscribe(member, 'Netflix', '2027-03-04');

      expect((await overviewOf(member)).decision?.recordId).toBe(sooner);
      await setReminder(member, sooner, { status: 'handled', date: '2027-03-04' });
      expect((await overviewOf(member)).decision?.recordId).toBe(later);
      await setReminder(member, later, { status: 'handled', date: '2027-03-06' });
      expect((await overviewOf(member)).decision).toBeNull();
    });

    it('asks about a renewal again once the user reopens its reminder', async () => {
      const member = await newMember();
      const netflix = await subscribe(member, 'Netflix', '2027-03-04');
      await setReminder(member, netflix, { status: 'handled', date: '2027-03-04' });
      expect((await overviewOf(member)).decision).toBeNull();

      await setReminder(member, netflix, { status: 'open', date: '2027-03-04' });

      expect((await overviewOf(member)).decision?.recordId).toBe(netflix);
    });

    it('leaves a price out when the subscription has none yet', async () => {
      const member = await newMember();
      await subscribe(member, 'Netflix', '2027-03-04', {});

      expect((await overviewOf(member)).decision).toMatchObject({ amount: null });
    });

    it('asks whether an ending commitment has ended once its date has come, not before', async () => {
      const member = await newMember();
      const gym = await subscribe(member, 'Gym', '2027-03-05');
      await member.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cancellation',
        { params: { path: { workspaceId: member.workspaceId, recordId: gym } } },
      );
      // It is ending, and still ahead: the cancellation is not asked about again.
      expect((await overviewOf(member)).decision).toBeNull();

      omniva.clock.setTo(new Date('2027-03-05T09:00:00.000Z'));

      expect((await overviewOf(member)).decision).toMatchObject({
        kind: 'ending',
        recordId: gym,
        date: '2027-03-05',
        daysUntil: 0,
      });
    });

    it('asks for the new date of a record that has expired', async () => {
      const member = await newMember();
      const passport = await create(member, 'document', 'Passport', { expiresOn: '2027-03-02' });
      omniva.clock.setTo(new Date('2027-03-04T09:00:00.000Z'));
      await omniva.passedDatesChecked();
      await omniva.recordChangesPassedOn();

      expect((await overviewOf(member)).decision).toMatchObject({
        kind: 'expired',
        recordId: passport,
        module: 'documents',
        fieldKey: 'expiresOn',
        date: '2027-03-02',
        daysUntil: -2,
        amount: null,
        cycle: null,
      });
    });

    it("never offers another workspace's renewal", async () => {
      const mine = await newMember();
      const theirs = await newMember();
      await subscribe(theirs, 'Their Netflix', '2027-03-04');

      expect((await overviewOf(mine)).decision).toBeNull();
      expect((await overviewOf(theirs)).decision).not.toBeNull();
    });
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

    expect(recentChanges.map(({ recordTitle, action }) => [recordTitle, action])).toEqual([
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

  it('says when a calendar entry is reminded and what a renewal is expected to cost', async () => {
    const member = await newMember();
    const { data: passport } = await member.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records',
      {
        params: { path: { workspaceId: member.workspaceId } },
        body: {
          typeKey: 'document',
          title: 'Passport',
          fields: { expiresOn: '2027-03-14' },
          reminderRules: [{ keyDateField: 'expiresOn', daysBefore: 30 }],
        },
      },
    );
    const { data: netflix } = await member.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records',
      {
        params: { path: { workspaceId: member.workspaceId } },
        body: {
          typeKey: 'subscription',
          title: 'Netflix',
          fields: { renewsOn: '2027-03-09', cost: 15_99, currency: 'EUR' },
          recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
        },
      },
    );
    const car = await create(member, 'vehicle', 'Family car', {
      registrationExpiresOn: '2027-03-10',
    });
    await omniva.recordChangesPassedOn();

    const entries = await calendarOf(member, { from: '2027-03-01', to: '2027-03-20' });

    const of = (id: string | undefined) => entries.find(({ recordId }) => recordId === id);
    expect(of(passport?.id)).toMatchObject({ reminderDaysBefore: [30], amount: null });
    expect(of(netflix?.id)?.amount).toEqual({ minorUnits: 15_99, currency: 'EUR' });
    expect(of(car)?.amount).toBeNull();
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
