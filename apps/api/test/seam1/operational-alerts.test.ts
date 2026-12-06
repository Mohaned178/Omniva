import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signedEmailEvent } from './support/email-events.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedEmailSender } from './support/scripted-email-sender.js';
import { testConfig } from './support/test-environment.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const DAYS_TO_CHOOSE_FROM = 3650;
/** From 09:00 to 17:00 UTC, the test users' time zone: well outside their quiet hours. */
const WORKING_HOURS = 8;
/** The worker's own checks wait this long, so each test decides when they run. */
const RARELY_MS = String(60 * MINUTE_MS);

/**
 * Alerts to Omniva's operators (spec, Operations): a reminder more than five minutes late, and
 * a spike of emails failing. Zero missed or wrong reminders is a hard gate (spec, M8).
 */
describe('alerts to Omniva’s operators', () => {
  let omniva: OmnivaHarness;
  const email = new ScriptedEmailSender(testConfig());

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      workerEmailSender: email,
      environment: { REMINDER_CHECK_INTERVAL_MS: RARELY_MS },
    });
  });
  beforeEach(() => {
    omniva.clock.setTo(HARNESS_START);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  interface UserWithReminderDue {
    readonly visitor: Visitor;
    readonly email: string;
    readonly workspaceId: string;
    readonly carId: string;
  }

  /** A user whose car's registration expires in five days: its reminder is due, and urgent. */
  async function userWithReminderDue(): Promise<UserWithReminderDue> {
    const visitor = await signedInUser(omniva);
    const { user, personalWorkspace } = await currentSessionOf(visitor);
    const { data: car } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: personalWorkspace.id } },
      body: {
        typeKey: 'vehicle',
        title: 'Family car',
        fields: { registrationExpiresOn: fiveDaysOn() },
      },
    });
    if (!car) throw new Error('The car was not created');
    await omniva.recordChangesPassedOn();
    return { visitor, email: user.email, workspaceId: personalWorkspace.id, carId: car.id };
  }

  /** The day five days after the harness clock's, in UTC, where the user's days are counted. */
  function fiveDaysOn(): string {
    return new Date(omniva.clock.now().getTime() + 5 * 24 * HOUR_MS).toISOString().slice(0, 10);
  }

  function lateAlertsAbout(workspaceId: string) {
    return omniva.alertsAbout(workspaceId).filter(({ name }) => name === 'reminders.late');
  }

  describe('a late reminder', () => {
    it('is alerted when it has not reached the app five minutes after it was due', async () => {
      const user = await userWithReminderDue();

      omniva.clock.advanceBy(5 * MINUTE_MS);
      await omniva.lateRemindersChecked();
      const onTime = lateAlertsAbout(user.workspaceId);
      omniva.clock.advanceBy(MINUTE_MS);
      await omniva.lateRemindersChecked();

      expect(onTime).toEqual([]);
      expect(lateAlertsAbout(user.workspaceId)).toEqual([
        { name: 'reminders.late', details: { workspaceId: user.workspaceId, late: 1 } },
      ]);
    });

    it('is alerted when an urgent reminder’s email has still not gone out five minutes on', async () => {
      const user = await userWithReminderDue();
      email.failNextSendTo(user.email);
      email.failNextSendTo(user.email);

      await omniva.remindersChecked();
      omniva.clock.advanceBy(6 * MINUTE_MS);
      await omniva.remindersChecked();
      await omniva.lateRemindersChecked();

      expect(lateAlertsAbout(user.workspaceId)).toEqual([
        { name: 'reminders.late', details: { workspaceId: user.workspaceId, late: 1 } },
      ]);
    });

    it('is not alerted once the reminder has reached the app and its email has gone out', async () => {
      const user = await userWithReminderDue();

      await omniva.remindersChecked();
      omniva.clock.advanceBy(10 * MINUTE_MS);
      await omniva.lateRemindersChecked();

      expect(lateAlertsAbout(user.workspaceId)).toEqual([]);
    });

    it('is still alerted when its record changed while it waited', async () => {
      const user = await userWithReminderDue();
      omniva.clock.advanceBy(4 * MINUTE_MS);
      // The change rebuilds the car's schedule, which must not make its reminder look new.
      await user.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: user.workspaceId, recordId: user.carId } },
        body: { title: 'Old car' },
      });
      await omniva.recordChangesPassedOn();
      omniva.clock.advanceBy(2 * MINUTE_MS);
      await omniva.lateRemindersChecked();

      expect(lateAlertsAbout(user.workspaceId)).toHaveLength(1);
    });
  });

  describe('a spike of email delivery failures', () => {
    /**
     * An hour of its own each run, so failures other tests report never fall in its window, and
     * in the working day, outside quiet hours, so urgent reminders' emails go out at once.
     */
    function aQuietHour(): Date {
      const day = Math.floor(Math.random() * DAYS_TO_CHOOSE_FROM);
      const hour = Math.floor(Math.random() * WORKING_HOURS);
      return new Date(Date.parse('2040-01-01T09:00:00.000Z') + day * DAY_MS + hour * HOUR_MS);
    }

    async function emailsFail(count: number): Promise<void> {
      for (let failure = 0; failure < count; failure += 1) {
        const event = {
          event: 'failed',
          recipient: 'gone@example.test',
          severity: 'permanent',
        } as const;
        await omniva.postEmailEvent(signedEmailEvent(event, { signedAt: omniva.clock.now() }));
      }
    }

    function spikeAlerts() {
      return omniva.alertsNamed('email.delivery-failures-spiking');
    }

    it('is alerted when ten emails fail within an hour', async () => {
      omniva.clock.setTo(aQuietHour());
      const before = spikeAlerts().length;

      await emailsFail(9);
      await omniva.deliveryFailuresChecked();
      const belowTheSpike = spikeAlerts().length;
      omniva.clock.advanceBy(30 * MINUTE_MS);
      await emailsFail(1);
      await omniva.deliveryFailuresChecked();

      expect(belowTheSpike).toBe(before);
      expect(spikeAlerts().slice(before)).toContainEqual({
        name: 'email.delivery-failures-spiking',
        details: { failures: 10, withinMinutes: 60 },
      });
    });

    it('is not alerted for failures spread over more than an hour', async () => {
      omniva.clock.setTo(aQuietHour());
      const before = spikeAlerts().length;

      await emailsFail(5);
      omniva.clock.advanceBy(61 * MINUTE_MS);
      await emailsFail(5);
      await omniva.deliveryFailuresChecked();

      expect(spikeAlerts().length).toBe(before);
    });

    it('counts an email once, however often the provider reports it failing', async () => {
      omniva.clock.setTo(aQuietHour());
      const before = spikeAlerts().length;
      const sameEmail = { headers: { 'message-id': `${randomUUID()}@omniva.test` } };

      for (let report = 0; report < 10; report += 1) {
        const event = {
          event: 'failed',
          recipient: 'gone@example.test',
          severity: 'temporary',
          message: sameEmail,
        } as const;
        await omniva.postEmailEvent(signedEmailEvent(event, { signedAt: omniva.clock.now() }));
      }
      const redelivered = {
        event: 'failed',
        recipient: 'gone@example.test',
        severity: 'permanent',
        id: 'one-event',
      } as const;
      for (let delivery = 0; delivery < 10; delivery += 1) {
        await omniva.postEmailEvent(
          signedEmailEvent(redelivered, { signedAt: omniva.clock.now() }),
        );
      }
      await omniva.deliveryFailuresChecked();

      expect(spikeAlerts().length).toBe(before);
    });

    it('counts sends the mail server fails as well as failures the provider reports', async () => {
      omniva.clock.setTo(aQuietHour());
      const before = spikeAlerts().length;
      const users = [];
      for (let user = 0; user < 5; user += 1) users.push(await userWithReminderDue());
      for (const user of users) email.failNextSendTo(user.email);

      await omniva.remindersChecked();
      await emailsFail(5);
      await omniva.deliveryFailuresChecked();

      expect(spikeAlerts().slice(before)).toContainEqual({
        name: 'email.delivery-failures-spiking',
        details: { failures: 10, withinMinutes: 60 },
      });
    });
  });
});
