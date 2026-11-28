import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { QuietHours } from '@omniva/schemas';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
/** The car's registration expires on 10 March; its reminder comes three days before, on 7 March. */
const REGISTRATION_EXPIRES_ON = '2027-03-10';
const DAY_MS = 24 * 60 * 60 * 1000;

interface Reminded {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
  readonly recordId: string;
}

/**
 * Reminders come on their day as the user's own time zone counts it, and their emails wait out
 * the user's quiet hours (spec D41, D50, D52; GLOSSARY.md, Time zone, Quiet hours).
 */
describe('Reminders in the user’s time zone and quiet hours', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function userIn(timeZone: string, quietHours: QuietHours | null): Promise<Reminded> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    const workspaceId = session.personalWorkspace.id;
    await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId } },
      body: { timeZone, quietHours },
    });
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey: 'vehicle',
        title: 'Daily driver',
        fields: { registrationExpiresOn: REGISTRATION_EXPIRES_ON },
        reminderRules: [{ keyDateField: 'registrationExpiresOn', daysBefore: 3 }],
      },
    });
    if (!data) throw new Error('The car was not created');
    await omniva.recordChangesPassedOn();
    return { visitor, email: session.user.email, workspaceId, recordId: data.id };
  }

  async function checkAt(instant: string): Promise<void> {
    omniva.clock.setTo(new Date(instant));
    await omniva.remindersChecked();
  }

  async function remindersTo({ email }: Reminded) {
    return (await omniva.mail.messagesTo(email)).filter(({ subject }) =>
      subject.startsWith('Reminder:'),
    );
  }

  async function remindedVia({ visitor, workspaceId, recordId }: Reminded) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
      params: { path: { workspaceId } },
    });
    return data?.upcoming.find((item) => item.recordId === recordId)?.remindedVia;
  }

  it('reminds a user far ahead of UTC once their own day has come, before it has in UTC', async () => {
    const user = await userIn('Pacific/Kiritimati', null);

    await checkAt('2027-03-06T09:30:00Z'); // 6 March, 23:30 there
    const beforeTheirDay = await remindersTo(user);
    await checkAt('2027-03-06T10:30:00Z'); // 7 March, 00:30 there

    expect(beforeTheirDay).toEqual([]);
    expect(await remindersTo(user)).toHaveLength(1);
  });

  it('waits for a user behind UTC until their own day has come', async () => {
    const user = await userIn('America/Los_Angeles', null);

    await checkAt('2027-03-07T07:30:00Z'); // 6 March, 23:30 there
    const beforeTheirDay = await remindersTo(user);
    await checkAt('2027-03-07T08:30:00Z'); // 7 March, 00:30 there

    expect(beforeTheirDay).toEqual([]);
    expect(await remindersTo(user)).toHaveLength(1);
  });

  it('shows a reminder in the app during quiet hours and emails it once they end', async () => {
    const user = await userIn('Europe/Berlin', { startsAt: '22:00', endsAt: '07:00' });

    await checkAt('2027-03-06T23:30:00Z'); // 7 March, 00:30 in Berlin
    const atNight = { emails: await remindersTo(user), inTheApp: await remindedVia(user) };
    await checkAt('2027-03-07T05:59:00Z'); // 06:59
    const justBeforeMorning = await remindersTo(user);
    await checkAt('2027-03-07T06:00:00Z'); // 07:00
    for (let day = 1; day <= 3; day += 1)
      await checkAt(new Date(Date.parse('2027-03-07T06:00:00Z') + day * DAY_MS).toISOString());

    expect(atNight).toEqual({ emails: [], inTheApp: 'app' });
    expect(justBeforeMorning).toEqual([]);
    expect(await remindersTo(user)).toHaveLength(1);
    expect(await remindedVia(user)).toBe('email');
  });

  it('counts the days of a snooze from the user’s own today', async () => {
    const user = await userIn('Asia/Tokyo', null);
    omniva.clock.setTo(new Date('2027-03-01T20:00:00Z')); // 1 March in UTC, 2 March in Tokyo

    const { response } = await user.visitor.api.PUT(
      '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
      {
        params: {
          path: {
            workspaceId: user.workspaceId,
            recordId: user.recordId,
            fieldKey: 'registrationExpiresOn',
          },
        },
        body: { date: REGISTRATION_EXPIRES_ON, status: 'snoozed', until: '2027-03-02' },
      },
    );

    expect(response.status).toBe(400);
  });
});
