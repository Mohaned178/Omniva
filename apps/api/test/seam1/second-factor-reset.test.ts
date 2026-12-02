import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  passwordGivenOnNewDevice,
  securityLogKinds,
  subjectsTo,
  tokenInEmail,
  twoFactorUser,
  type TwoFactorUser,
} from './support/account-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD } from './support/users.js';

const HOUR_MS = 60 * 60 * 1000;
const WAIT_MS = 72 * HOUR_MS;
const CONFIRMATION_LINK = 'Confirm your two-factor reset';
const STARTED = 'Two-factor sign-in will be turned off in 72 hours';

describe('Second-factor reset for a user who lost their app and their Recovery codes', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  /** Asks for a reset from the second-factor step and confirms it from the emailed link. */
  async function resetStarted(holder: TwoFactorUser) {
    const device = await passwordGivenOnNewDevice(omniva, holder.email);
    const requested = await device.api.POST('/v1/auth/second-factor-reset-request');
    const token = await tokenInEmail(omniva, holder.email, CONFIRMATION_LINK);
    const confirmed = await omniva.visitor().api.POST('/v1/auth/second-factor-reset/confirmation', {
      body: { token },
    });
    return { requested, confirmed };
  }

  async function signInWithPassword(email: string) {
    return omniva.visitor().api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
  }

  it('starts a 72-hour wait once the emailed link is confirmed, and still asks for the Second factor meanwhile', async () => {
    const holder = await twoFactorUser(omniva);
    const now = omniva.clock.now();

    const { requested, confirmed } = await resetStarted(holder);
    omniva.clock.advanceBy(WAIT_MS - HOUR_MS);
    const duringWait = await signInWithPassword(holder.email);

    expect(requested.response.status).toBe(202);
    expect(confirmed.data).toEqual({
      completesAt: new Date(now.getTime() + WAIT_MS).toISOString(),
    });
    expect(duringWait.response.status).toBe(202);
  });

  it('turns two-factor sign-in off once the wait is over, so the password alone signs in', async () => {
    const holder = await twoFactorUser(omniva);
    await resetStarted(holder);

    omniva.clock.advanceBy(WAIT_MS);
    const afterWait = await signInWithPassword(holder.email);
    const { data } = await holder.user.api.GET('/v1/account/security');

    expect(afterWait.response.status).toBe(204);
    expect(data).toMatchObject({ twoFactor: { isOn: false }, secondFactorReset: null });
    await expect
      .poll(() => subjectsTo(omniva, holder.email))
      .toContain('Your two-factor reset is complete');
    expect(await securityLogKinds(holder.user)).toEqual(
      expect.arrayContaining(['second-factor-reset-started', 'second-factor-reset-completed']),
    );
  });

  it('announces the wait by email, on every signed-in Device and in the Security log', async () => {
    const holder = await twoFactorUser(omniva);
    const now = omniva.clock.now();

    await resetStarted(holder);
    const { data: session } = await holder.user.api.GET('/v1/session');
    const { data: security } = await holder.user.api.GET('/v1/account/security');
    const announcement = await omniva.mail.waitForMessageTo(holder.email, { subject: STARTED });

    const completesAt = new Date(now.getTime() + WAIT_MS).toISOString();
    expect(session?.pendingSecondFactorReset).toEqual({ completesAt });
    expect(security?.secondFactorReset).toEqual({ completesAt });
    expect(announcement.text).toMatch(/\/second-factor-reset\/cancel\?token=\S+/);
    expect(await securityLogKinds(holder.user)).toContain('second-factor-reset-started');
  });

  it('completes once the wait is over on a Device that stays signed in, so no past date is announced', async () => {
    const holder = await twoFactorUser(omniva);
    await resetStarted(holder);

    omniva.clock.advanceBy(WAIT_MS);
    const { data: session } = await holder.user.api.GET('/v1/session');
    const { data: security } = await holder.user.api.GET('/v1/account/security');

    expect(session?.pendingSecondFactorReset).toBeNull();
    expect(security).toMatchObject({ twoFactor: { isOn: false }, secondFactorReset: null });
    expect(await securityLogKinds(holder.user)).toContain('second-factor-reset-completed');
  });

  it('limits how many resets one internet address may ask for', async () => {
    const holder = await twoFactorUser(omniva);
    const device = await passwordGivenOnNewDevice(omniva, holder.email);

    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const { response } = await device.api.POST('/v1/auth/second-factor-reset-request');
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(202));
    expect(statuses.at(-1)).toBe(429);
  });

  it('is cancelled from any signed-in Device, after which the Second factor is still asked for', async () => {
    const holder = await twoFactorUser(omniva);
    await resetStarted(holder);

    const cancelled = await holder.user.api.POST('/v1/account/second-factor-reset/cancellation');
    omniva.clock.advanceBy(WAIT_MS);
    const afterWait = await signInWithPassword(holder.email);
    const { data: session } = await holder.user.api.GET('/v1/session');

    expect(cancelled.response.status).toBe(204);
    expect(afterWait.response.status).toBe(202);
    expect(session?.pendingSecondFactorReset).toBeNull();
    await expect
      .poll(() => subjectsTo(omniva, holder.email))
      .toContain('The two-factor reset for your Omniva account was cancelled');
    expect(await securityLogKinds(holder.user)).toContain('second-factor-reset-cancelled');
  });

  it('is cancelled from the link in the announcement, without signing in', async () => {
    const holder = await twoFactorUser(omniva);
    await resetStarted(holder);
    const cancelLink = /\/second-factor-reset\/cancel\?token=(\S+)/.exec(
      (await omniva.mail.waitForMessageTo(holder.email, { subject: STARTED })).text,
    );

    const cancelled = await omniva.visitor().api.POST('/v1/auth/second-factor-reset/cancellation', {
      body: { token: cancelLink?.[1] ?? '' },
    });
    omniva.clock.advanceBy(WAIT_MS);
    const afterWait = await signInWithPassword(holder.email);

    expect(cancelled.response.status).toBe(204);
    expect(afterWait.response.status).toBe(202);
  });

  it('cannot be asked for without the password', async () => {
    const holder = await twoFactorUser(omniva);

    const { error, response } = await omniva
      .visitor()
      .api.POST('/v1/auth/second-factor-reset-request');

    expect(response.status).toBe(401);
    expect(error).toMatchObject({ code: 'SIGN_IN_NOT_STARTED' });
    expect(await subjectsTo(omniva, holder.email)).not.toContain(CONFIRMATION_LINK);
  });

  it('refuses a confirmation link that is not genuine', async () => {
    const { error, response } = await omniva
      .visitor()
      .api.POST('/v1/auth/second-factor-reset/confirmation', {
        body: { token: 'not-a-real-token' },
      });

    expect(response.status).toBe(400);
    expect(error).toMatchObject({ code: 'INVALID_RESET_LINK' });
  });
});
