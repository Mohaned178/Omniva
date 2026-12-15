import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { verifiedUser } from './support/users.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_TO_CHOOSE_FROM = 3650;
const QUOTA = 10;
/** Four fifths of the quota. */
const WARN_AT = 8;

/**
 * Alerts to Omniva's operators when the day's emails near the mail provider's quota (spec,
 * Operations; ADR 0023).
 */
describe('the day’s email quota', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      environment: { EMAIL_DAILY_QUOTA: String(QUOTA), REMINDER_CHECK_INTERVAL_MS: '3600000' },
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  const nearAlerts = () => omniva.alertsNamed('email.daily-quota-near');

  it('is alerted once, when the emails sent today reach 80% of it', async () => {
    // A day of its own each run, so the counts of other runs never fall in it.
    const day = Math.floor(Math.random() * DAYS_TO_CHOOSE_FROM);
    omniva.clock.setTo(new Date(Date.parse('2040-01-01T09:00:00.000Z') + day * DAY_MS));
    const before = nearAlerts().length;

    // Each sign-up sends one verification email.
    for (let signUp = 0; signUp < WARN_AT - 1; signUp += 1) await verifiedUser(omniva);
    await omniva.emailQuotaChecked();
    const belowTheWarning = nearAlerts().length;
    await verifiedUser(omniva);
    await omniva.emailQuotaChecked();
    await verifiedUser(omniva);
    await omniva.emailQuotaChecked();

    expect(belowTheWarning).toBe(before);
    expect(nearAlerts().slice(before)).toEqual([
      { name: 'email.daily-quota-near', details: { sentToday: WARN_AT, quota: QUOTA } },
    ]);
  });

  it('counts each day on its own', async () => {
    const day = Math.floor(Math.random() * DAYS_TO_CHOOSE_FROM);
    omniva.clock.setTo(new Date(Date.parse('2041-01-01T09:00:00.000Z') + day * DAY_MS));
    const before = nearAlerts().length;

    await verifiedUser(omniva);
    await omniva.emailQuotaChecked();

    expect(nearAlerts().length).toBe(before);
  });
});
