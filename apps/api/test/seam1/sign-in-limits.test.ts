import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  accountHolder,
  passwordGivenOnNewDevice,
  securityLogKinds,
  subjectsTo,
  twoFactorUser,
} from './support/account-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD, newEmail } from './support/users.js';

const WRONG_PASSWORD = 'a guess at the password';
/** Five wrong passwords to one address pause sign-in to it for the rest of 15 minutes. */
const WRONG_PASSWORDS_BEFORE_LOCKOUT = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const LOCKED_SUBJECT = 'Sign-in to your Omniva account is paused';

describe('limits on sign-in, sign-up and password reset', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function guess(email: string, password = WRONG_PASSWORD) {
    // Each guess from a new address, as a spread-out guessing attack would come.
    return omniva.visitor().api.POST('/v1/auth/sign-in', { body: { email, password } });
  }

  it('pauses sign-in to an address after repeated wrong passwords, even with the right one, and emails its user', async () => {
    const { email, user } = await accountHolder(omniva);

    const guesses = [];
    for (let attempt = 0; attempt < WRONG_PASSWORDS_BEFORE_LOCKOUT; attempt += 1) {
      guesses.push((await guess(email)).response.status);
    }
    const withRightPassword = await guess(email, PASSWORD);

    expect(guesses).toEqual(Array(WRONG_PASSWORDS_BEFORE_LOCKOUT).fill(401));
    expect(withRightPassword.response.status).toBe(429);
    expect(withRightPassword.error).toMatchObject({ code: 'SIGN_IN_LOCKED' });
    const notice = await omniva.mail.waitForMessageTo(email, { subject: LOCKED_SUBJECT });
    expect(notice.text).toContain('reset your password');
    expect(await securityLogKinds(user)).toContain('sign-in-locked');
  });

  it('counts wrong Second factors toward the pause, so knowing the password buys no more guesses', async () => {
    const { email } = await twoFactorUser(omniva);

    const codes = [];
    for (let attempt = 0; attempt < WRONG_PASSWORDS_BEFORE_LOCKOUT; attempt += 1) {
      const device = await passwordGivenOnNewDevice(omniva, email);
      const { response } = await device.api.POST('/v1/auth/sign-in/second-factor', {
        body: { method: 'authenticator', code: '000000' },
      });
      codes.push(response.status);
    }
    const withRightPassword = await guess(email, PASSWORD);

    expect(codes).toEqual(Array(WRONG_PASSWORDS_BEFORE_LOCKOUT).fill(401));
    expect(withRightPassword.error).toMatchObject({ code: 'SIGN_IN_LOCKED' });
    await omniva.mail.waitForMessageTo(email, { subject: LOCKED_SUBJECT });
  });

  it('lets the user sign in again once the pause is over', async () => {
    const { email } = await accountHolder(omniva);
    for (let attempt = 0; attempt < WRONG_PASSWORDS_BEFORE_LOCKOUT; attempt += 1) {
      await guess(email);
    }

    omniva.clock.advanceBy(LOCKOUT_MS);
    const afterPause = await guess(email, PASSWORD);

    expect(afterPause.response.status).toBe(204);
  });

  it('answers guesses at an address nobody uses exactly as at a real one', async () => {
    const { email } = await accountHolder(omniva);
    const unknown = newEmail();

    const real = [];
    const nobody = [];
    for (let attempt = 0; attempt <= WRONG_PASSWORDS_BEFORE_LOCKOUT; attempt += 1) {
      real.push((await guess(email)).error);
      nobody.push((await guess(unknown)).error);
    }

    expect(nobody).toEqual(real);
    expect(await omniva.mail.messagesTo(unknown)).toEqual([]);
  });

  it('emails the user once per pause, however many more guesses follow', async () => {
    const { email } = await accountHolder(omniva);

    for (let attempt = 0; attempt < WRONG_PASSWORDS_BEFORE_LOCKOUT * 3; attempt += 1) {
      await guess(email);
    }
    await omniva.mail.waitForMessageTo(email, { subject: LOCKED_SUBJECT });

    expect((await subjectsTo(omniva, email)).filter((s) => s === LOCKED_SUBJECT)).toHaveLength(1);
  });

  it('limits how many sign-ins one internet address may try', async () => {
    const attacker = omniva.visitor();

    const statuses = [];
    for (let attempt = 0; attempt < 31; attempt += 1) {
      const { response } = await attacker.api.POST('/v1/auth/sign-in', {
        body: { email: newEmail(), password: WRONG_PASSWORD },
      });
      statuses.push(response.status);
    }
    const { error } = await attacker.api.POST('/v1/auth/sign-in', {
      body: { email: newEmail(), password: WRONG_PASSWORD },
    });

    expect(statuses.slice(0, 30)).toEqual(Array(30).fill(401));
    expect(statuses.at(-1)).toBe(429);
    expect(error).toMatchObject({ code: 'TOO_MANY_ATTEMPTS' });
  });

  it('limits how many sign-ups one internet address may make', async () => {
    const visitor = omniva.visitor();

    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const { response } = await visitor.api.POST('/v1/auth/sign-up', {
        body: { email: newEmail(), password: PASSWORD },
      });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(202));
    expect(statuses.at(-1)).toBe(429);
  });

  it('limits password reset requests from one internet address, and links sent to one address', async () => {
    const { email } = await accountHolder(omniva);
    const visitor = omniva.visitor();

    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const { response } = await visitor.api.POST('/v1/auth/password-reset-request', {
        body: { email },
      });
      statuses.push(response.status);
    }
    await omniva.mail.waitForMessageTo(email, { subject: 'Reset your Omniva password' });

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(202));
    expect(statuses.at(-1)).toBe(429);
    await expect
      .poll(async () =>
        (await subjectsTo(omniva, email)).filter((s) => s === 'Reset your Omniva password'),
      )
      .toHaveLength(3);
  });
});
