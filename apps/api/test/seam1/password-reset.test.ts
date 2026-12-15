import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  passwordUser,
  linkInEmail,
  passwordGivenOnNewDevice,
  securityLogKinds,
  subjectsTo,
  tokenInEmail,
  twoFactorUser,
} from './support/sign-in-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { TEST_WEB_ORIGIN } from './support/test-environment.js';
import { PASSWORD, newEmail } from './support/users.js';

const NEW_PASSWORD = 'a new and longer passphrase';
const RESET_LINK = 'Reset your Omniva password';

describe('password reset by email link', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('emails a link to the web app that resets the password', async () => {
    const { email } = await passwordUser(omniva);
    const visitor = omniva.visitor();

    const requested = await visitor.api.POST('/v1/auth/password-reset-request', {
      body: { email },
    });
    const link = await linkInEmail(omniva, email, RESET_LINK);
    const reset = await visitor.api.POST('/v1/auth/password-reset', {
      body: { token: link.searchParams.get('token') ?? '', password: NEW_PASSWORD },
    });
    const withNew = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email, password: NEW_PASSWORD } });
    const withOld = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

    expect(requested.response.status).toBe(202);
    expect(`${link.origin}${link.pathname}`).toBe(`${TEST_WEB_ORIGIN}/reset-password`);
    expect(reset.response.status).toBe(204);
    expect(withNew.response.status).toBe(204);
    expect(withOld.response.status).toBe(401);
  });

  it('answers a request for an unknown address exactly as for a known one, and sends nothing', async () => {
    const { email } = await passwordUser(omniva);
    const unknown = newEmail();

    const known = await omniva.visitor().api.POST('/v1/auth/password-reset-request', {
      body: { email },
    });
    const stranger = await omniva.visitor().api.POST('/v1/auth/password-reset-request', {
      body: { email: unknown },
    });
    await linkInEmail(omniva, email, RESET_LINK);

    expect(stranger.response.status).toBe(known.response.status);
    expect(await stranger.response.text()).toBe(await known.response.text());
    expect(await omniva.mail.messagesTo(unknown)).toEqual([]);
  });

  it('notifies the user that their password was reset, and records it', async () => {
    const { email, user } = await passwordUser(omniva);
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);

    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });
    const signedInAgain = omniva.visitor();
    await signedInAgain.api.POST('/v1/auth/sign-in', {
      body: { email, password: NEW_PASSWORD },
    });

    await expect.poll(() => subjectsTo(omniva, email)).toContain('Your Omniva password was reset');
    expect(await securityLogKinds(signedInAgain)).toContain('password-reset');
    // Without two-factor sign-in, a reset signs every Device out: whoever knew the old
    // password is out too.
    expect((await user.api.GET('/v1/session')).response.status).toBe(401);
  });

  it('signs out an old Device whose session was already looked up and cached', async () => {
    const { email, user } = await passwordUser(omniva);
    const before = await user.api.GET('/v1/session');
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);

    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });

    expect(before.response.status).toBe(200);
    expect((await user.api.GET('/v1/session')).response.status).toBe(401);
    expect((await user.api.GET('/v1/session')).response.status).toBe(401);
  });

  it('lifts a sign-in pause at once, so the new password signs in', async () => {
    const { email } = await passwordUser(omniva);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await omniva.visitor().api.POST('/v1/auth/sign-in', { body: { email, password: 'wrong' } });
    }
    const paused = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);

    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });
    const signedIn = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email, password: NEW_PASSWORD } });

    expect(paused.response.status).toBe(429);
    expect(signedIn.response.status).toBe(204);
  });

  it('lifts the sign-in pause of a two-factor user too, and the email says the Devices stayed signed in', async () => {
    const holder = await twoFactorUser(omniva);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await omniva
        .visitor()
        .api.POST('/v1/auth/sign-in', { body: { email: holder.email, password: 'wrong' } });
    }
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', {
      body: { email: holder.email },
    });
    const token = await tokenInEmail(omniva, holder.email, RESET_LINK);

    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });
    const signedIn = await omniva.visitor().api.POST('/v1/auth/sign-in', {
      body: { email: holder.email, password: NEW_PASSWORD },
    });

    expect(signedIn.response.status).not.toBe(429);
    const notice = await omniva.mail.waitForMessageTo(holder.email, {
      subject: 'Your Omniva password was reset',
    });
    expect(notice.text).toContain('Your Devices stayed signed in');
    expect(notice.text).not.toContain('Every Device was signed out');
  });

  it('says in its email that every Device was signed out, when there is no two-factor sign-in', async () => {
    const { email } = await passwordUser(omniva);
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);

    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });

    const notice = await omniva.mail.waitForMessageTo(email, {
      subject: 'Your Omniva password was reset',
    });
    expect(notice.text).toContain('Every Device was signed out');
  });

  it('keeps a two-factor user’s Devices signed in, so a Second-factor reset begun from the inbox alone is seen and stopped there', async () => {
    const holder = await twoFactorUser(omniva);
    // Someone with only the inbox resets the password, then asks to reset the second factor.
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', {
      body: { email: holder.email },
    });
    const token = await tokenInEmail(omniva, holder.email, RESET_LINK);
    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });
    const intruder = await passwordGivenOnNewDevice(omniva, holder.email, NEW_PASSWORD);
    await intruder.api.POST('/v1/auth/second-factor-reset-request');
    const confirmation = await tokenInEmail(omniva, holder.email, 'Confirm your two-factor reset');
    await omniva.visitor().api.POST('/v1/auth/second-factor-reset/confirmation', {
      body: { token: confirmation },
    });

    const { data: session } = await holder.user.api.GET('/v1/session');
    const cancelled = await holder.user.api.POST('/v1/security/second-factor-reset/cancellation');

    expect(session?.pendingSecondFactorReset).not.toBeNull();
    expect(cancelled.response.status).toBe(204);
  });

  it('refuses a reset link that was used already or is not genuine', async () => {
    const { email } = await passwordUser(omniva);
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);
    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });

    const reused = await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: 'someone else’s choice' },
    });
    const forged = await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token: 'not-a-real-token', password: 'someone else’s choice' },
    });

    expect(reused.response.status).toBe(400);
    expect(reused.error).toMatchObject({ code: 'INVALID_RESET_LINK' });
    expect(forged.error).toMatchObject({ code: 'INVALID_RESET_LINK' });
  });

  it('still asks for the Second factor after a reset: an inbox alone does not get in', async () => {
    const { email } = await twoFactorUser(omniva);
    await omniva.visitor().api.POST('/v1/auth/password-reset-request', { body: { email } });
    const token = await tokenInEmail(omniva, email, RESET_LINK);
    await omniva.visitor().api.POST('/v1/auth/password-reset', {
      body: { token, password: NEW_PASSWORD },
    });

    const device = await passwordGivenOnNewDevice(omniva, email, NEW_PASSWORD);

    expect((await device.api.GET('/v1/session')).response.status).toBe(401);
  });
});
