import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withDatabaseAdmin } from './support/database-admin.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedEmailSender } from './support/scripted-email-sender.js';
import { testConfig } from './support/test-environment.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
/** The car's registration expires on 10 March; it reminds a week and three days before. */
const REGISTRATION_EXPIRES_ON = '2027-03-10';
const TITLE = 'Daily driver';
const DAY_MS = 24 * 60 * 60 * 1000;
const DELIVERY_TIMEOUT_MS = 15_000;
/** So rarely that the worker's own timer never fires in a test: only the test's checks run. */
const RARELY_MS = String(60 * 60 * 1000);
const RECONCILIATION_ALERT = 'reminders.schedule-repaired';

interface Reminded {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
  readonly recordId: string;
}

async function userWithACar(omniva: OmnivaHarness): Promise<Reminded> {
  omniva.clock.setTo(HARNESS_START);
  const visitor = await signedInUser(omniva);
  const session = await currentSessionOf(visitor);
  const workspaceId = session.personalWorkspace.id;
  // No quiet hours, so the checks below at any hour send what is due.
  await visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
    params: { path: { workspaceId } },
    body: { timeZone: 'UTC', quietHours: null },
  });
  const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: {
      typeKey: 'vehicle',
      title: TITLE,
      fields: { registrationExpiresOn: REGISTRATION_EXPIRES_ON },
      reminderRules: [
        { keyDateField: 'registrationExpiresOn', daysBefore: 7 },
        { keyDateField: 'registrationExpiresOn', daysBefore: 3 },
      ],
    },
  });
  if (!data) throw new Error('The car was not created');
  await omniva.recordChangesPassedOn();
  return { visitor, email: session.user.email, workspaceId, recordId: data.id };
}

/**
 * Breaks the car's schedule the ways it could go wrong: the three-day notice lost, the week's
 * notice moved past its day, and a notice no rule gives.
 */
async function corruptTheScheduleOf({ workspaceId, recordId }: Reminded): Promise<void> {
  await withDatabaseAdmin(async (admin) => {
    await admin.query(`DELETE FROM reminder_notice WHERE record_id = $1 AND days_before = 3`, [
      recordId,
    ]);
    await admin.query(
      `UPDATE reminder_notice SET remind_on = '2027-03-09' WHERE record_id = $1 AND days_before = 7`,
      [recordId],
    );
    await admin.query(
      `INSERT INTO reminder_notice
         (id, workspace_id, record_id, field_key, occurs_on, days_before, remind_on, lapses_on)
       VALUES (gen_random_uuid()::text, $1, $2, 'registrationExpiresOn', '2027-03-10', 1,
               '2027-03-09', '2027-03-10')`,
      [workspaceId, recordId],
    );
  });
}

/** One check a day, at nine in the morning, from 2 March to two days after the date. */
async function dailyChecksThrough(omniva: OmnivaHarness): Promise<void> {
  for (
    let time = Date.parse('2027-03-02T09:00:00Z');
    time <= Date.parse('2027-03-12T09:00:00Z');
    time += DAY_MS
  ) {
    omniva.clock.setTo(new Date(time));
    await omniva.remindersChecked();
  }
}

async function remindersTo(omniva: OmnivaHarness, { email }: Reminded) {
  return (await omniva.mail.messagesTo(email)).filter(({ subject }) =>
    subject.startsWith('Reminder:'),
  );
}

/** How far ahead each reminder emailed so far said the date was, oldest first. */
async function daysAheadRemindedOf(omniva: OmnivaHarness, { email }: Reminded) {
  return (await omniva.mail.fullMessagesTo(email))
    .filter(({ subject }) => subject.startsWith('Reminder:'))
    .map(({ text }) => /in (\d+) days/.exec(text)?.[1] ?? text);
}

/**
 * The daily reconciliation (ADR 0012; spec, Reminders): it rebuilds the expected schedule from
 * Key dates, compares it with the live one, repairs any difference and raises an alert. Zero
 * missed or wrong reminders is a hard gate (spec, M8).
 */
describe('Reminder reconciliation', () => {
  let omniva: OmnivaHarness;
  const email = new ScriptedEmailSender(testConfig());

  // The tests step a fake clock a day at a time and run each check themselves. With the
  // worker's own timer firing too, its look for Late reminders could run just after the clock
  // jumped and before the test's check delivered what that day made due, and raise a false alert.
  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      workerEmailSender: email,
      environment: { REMINDER_CHECK_INTERVAL_MS: RARELY_MS },
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('repairs a corrupted schedule before any reminder is missed, and raises an alert', async () => {
    const user = await userWithACar(omniva);
    await corruptTheScheduleOf(user);

    omniva.clock.setTo(new Date('2027-03-02T00:15:00Z'));
    await omniva.scheduleReconciled();
    await dailyChecksThrough(omniva);

    expect(await daysAheadRemindedOf(omniva, user)).toEqual(['7', '3']);
    expect(omniva.alertsAbout(user.workspaceId)).toEqual([
      {
        name: RECONCILIATION_ALERT,
        details: { workspaceId: user.workspaceId, missing: 1, wrong: 1, unexpected: 1 },
      },
    ]);
  });

  it('would have missed the reminder without it, which is why it runs every day', async () => {
    const user = await userWithACar(omniva);
    await corruptTheScheduleOf(user);

    await dailyChecksThrough(omniva);

    expect(await daysAheadRemindedOf(omniva, user)).not.toContain('3');
  });

  it('raises no alert and changes nothing when the schedule is what the Key dates give', async () => {
    const user = await userWithACar(omniva);

    omniva.clock.setTo(new Date('2027-03-02T00:15:00Z'));
    await omniva.scheduleReconciled();
    await dailyChecksThrough(omniva);

    expect(omniva.alertsAbout(user.workspaceId)).toEqual([]);
    expect(await daysAheadRemindedOf(omniva, user)).toEqual(['7', '3']);
  });

  it('alerts with identifiers and counts only, never what the records say', async () => {
    const user = await userWithACar(omniva);
    await corruptTheScheduleOf(user);

    omniva.clock.setTo(new Date('2027-03-02T00:15:00Z'));
    await omniva.scheduleReconciled();

    expect(JSON.stringify(omniva.alertsAbout(user.workspaceId))).not.toContain(TITLE);
  });

  it('is scheduled by the worker to run every day', async () => {
    const schedules = await withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{ cron: string }>(
        `SELECT cron FROM pgboss.schedule WHERE name = 'reminders.reconcile'`,
      );
      return rows.map(({ cron }) => cron);
    });

    expect(schedules).toHaveLength(1);
    expect(schedules[0]).toMatch(/^\d+ \d+ \* \* \*$/);
  });
});

/** The one case that needs the worker's own timer, as it delivers while the email is held. */
describe('Reminder reconciliation with an email still owed', () => {
  let omniva: OmnivaHarness;
  const email = new ScriptedEmailSender(testConfig());

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ workerEmailSender: email });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('keeps an email still owed, and raises no alert for it', async () => {
    const user = await userWithACar(omniva);
    const held = email.holdNextSendTo(user.email);

    omniva.clock.setTo(new Date('2027-03-03T09:00:00Z'));
    await held.reached;
    await omniva.scheduleReconciled();
    held.fail();

    await expect
      .poll(() => remindersTo(omniva, user), { timeout: DELIVERY_TIMEOUT_MS })
      .toHaveLength(1);
    // The email is late by now, which the Late reminder check rightly says; reconciliation
    // itself has nothing to repair.
    expect(
      omniva.alertsAbout(user.workspaceId).filter(({ name }) => name !== 'reminders.late'),
    ).toEqual([]);
  });
});
