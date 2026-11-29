import type { components } from '@omniva/api-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CaughtMessage } from './support/mail-catcher.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const DELIVERY_TIMEOUT_MS = 15_000;

interface Member {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
}

type NewRecord = components['schemas']['CreateRecordRequest'];

/**
 * Recurring Events and Tasks repeat on schedule, set up once (spec D58), and every reminder
 * that came stays on the attention list until it is handled, even once its occurrence has
 * passed and the next one has taken its place (spec D52).
 */
describe('Recurring Events and Tasks', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, email: session.user.email, workspaceId: session.personalWorkspace.id };
  }

  async function create({ visitor, workspaceId }: Member, body: NewRecord): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body,
    });
    if (!data) throw new Error('The record was not created');
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  const birthday: NewRecord = {
    typeKey: 'stand_in_event',
    title: 'Mum’s birthday',
    fields: { startsAt: '1960-04-20' },
    recurrence: { rule: 'FREQ=YEARLY' },
  };

  async function itIsNow(instant: string): Promise<void> {
    omniva.clock.setTo(new Date(instant));
    await omniva.passedDatesChecked();
    await omniva.recordChangesPassedOn();
    await omniva.remindersChecked();
  }

  async function remindersTo({ email }: Member): Promise<readonly CaughtMessage[]> {
    return (await omniva.mail.messagesTo(email)).filter(({ subject }) =>
      subject.startsWith('Reminder:'),
    );
  }

  async function attentionFor({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
      params: { path: { workspaceId } },
    });
    return (data?.upcoming ?? []).filter((item) => item.recordId === recordId);
  }

  function handle(
    { visitor, workspaceId }: Member,
    recordId: string,
    fieldKey: string,
    date: string,
  ) {
    return visitor.api.PUT(
      '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
      { params: { path: { workspaceId, recordId, fieldKey } }, body: { date, status: 'handled' } },
    );
  }

  it('reminds of a birthday once each year, without changing the record', async () => {
    const member = await newMember();
    const recordId = await create(member, birthday);

    await itIsNow('2027-04-13T08:00:00Z');
    await itIsNow('2027-04-14T08:00:00Z');
    await itIsNow('2027-04-21T08:00:00Z');
    await itIsNow('2028-04-13T08:00:00Z');
    await itIsNow('2028-04-14T08:00:00Z');

    await expect
      .poll(async () => (await remindersTo(member)).length, { timeout: DELIVERY_TIMEOUT_MS })
      .toBe(2);
    const { data: record } = await member.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}',
      { params: { path: { workspaceId: member.workspaceId, recordId } } },
    );
    expect(record?.fields.startsAt).toBe('1960-04-20');
    const { data: history } = await member.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId: member.workspaceId, recordId } } },
    );
    expect(history?.entries.map(({ action }) => action)).toEqual(['created']);
  });

  it('shows this year’s birthday as coming up, then next year’s once it has passed', async () => {
    const member = await newMember();
    const recordId = await create(member, { ...birthday, reminderRules: [] });

    const before = await attentionFor(member, recordId);
    await itIsNow('2028-03-01T08:00:00Z');

    expect(before.map(({ date }) => date)).toEqual(['2027-04-20']);
    expect((await attentionFor(member, recordId)).map(({ date }) => date)).toEqual(['2028-04-20']);
  });

  it('keeps a birthday’s reminder on the attention list after the day, until it is handled', async () => {
    const member = await newMember();
    const recordId = await create(member, birthday);
    await itIsNow('2027-04-13T08:00:00Z');
    await expect
      .poll(async () => (await remindersTo(member)).length, { timeout: DELIVERY_TIMEOUT_MS })
      .toBe(1);

    await itIsNow('2027-06-01T08:00:00Z');
    const afterTheDay = await attentionFor(member, recordId);
    const handled = await handle(member, recordId, 'startsAt', '2027-04-20');
    await omniva.recordChangesPassedOn();

    expect(afterTheDay).toEqual([
      expect.objectContaining({ date: '2027-04-20', daysUntil: -42, remindedVia: 'email' }),
    ]);
    expect(handled.response.status).toBe(200);
    expect(await attentionFor(member, recordId)).toEqual([]);
  });

  it('keeps the reminder of a renewal Omniva rolled forward on the attention list, until it is handled', async () => {
    const member = await newMember();
    const recordId = await create(member, {
      typeKey: 'stand_in_subscription',
      title: 'Car insurance',
      fields: { renewsOn: '2027-03-31' },
      recurrence: { rule: 'FREQ=YEARLY', isAutoRenewing: true },
    });
    await itIsNow('2027-03-01T10:00:00Z');

    await itIsNow('2027-04-01T08:00:00Z');

    expect(await attentionFor(member, recordId)).toEqual([
      expect.objectContaining({ date: '2027-03-31', daysUntil: -1, remindedVia: 'digest' }),
    ]);
  });

  it('refuses to handle a day that is no occurrence of the date', async () => {
    const member = await newMember();
    const recordId = await create(member, birthday);

    const { response } = await handle(member, recordId, 'startsAt', '2026-04-21');

    expect(response.status).toBe(404);
  });

  it('leaves a recurring Task due on its day until it is done', async () => {
    const member = await newMember();
    const recordId = await create(member, {
      typeKey: 'stand_in_task',
      title: 'Service the car',
      fields: { dueOn: '2027-03-10' },
      recurrence: { rule: 'FREQ=YEARLY' },
    });

    await itIsNow('2027-03-11T08:00:00Z');

    expect(await attentionFor(member, recordId)).toEqual([
      expect.objectContaining({ date: '2027-03-10', daysUntil: -1 }),
    ]);
  });
});
