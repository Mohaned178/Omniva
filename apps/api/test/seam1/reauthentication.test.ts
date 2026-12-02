import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  passwordUser,
  securityLogKinds,
  subjectsTo,
  tokenInEmail,
  twoFactorUser,
} from './support/sign-in-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD, newEmail } from './support/users.js';

const NEW_PASSWORD = 'a new and longer passphrase';
const CONFIRM_NEW_ADDRESS = 'Confirm your new email address for Omniva';

describe('Re-authentication before sensitive changes', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('refuses every sensitive change from an open session without the password', async () => {
    const { user } = await passwordUser(omniva);
    const wrong = { password: 'left open on a shared computer' };

    const attempts = await Promise.all([
      user.api.POST('/v1/security/two-factor/setup', { body: wrong }),
      user.api.POST('/v1/security/passkeys/options', { body: wrong }),
      user.api.POST('/v1/security/password', { body: { ...wrong, newPassword: NEW_PASSWORD } }),
      user.api.POST('/v1/security/email', { body: { ...wrong, newEmail: newEmail() } }),
    ]);

    expect(attempts.map(({ response }) => response.status)).toEqual([403, 403, 403, 403]);
    expect(attempts.map(({ error }) => error?.code)).toEqual(
      Array(4).fill('REAUTHENTICATION_FAILED'),
    );
  });

  it('asks a user with two-factor sign-in for their Second factor as well as the password', async () => {
    const holder = await twoFactorUser(omniva);

    const passwordOnly = await holder.user.api.POST('/v1/security/two-factor/turn-off', {
      body: { password: PASSWORD },
    });
    const withCode = await holder.user.api.POST('/v1/security/two-factor/turn-off', {
      body: {
        password: PASSWORD,
        secondFactor: { method: 'authenticator', code: holder.app.code() },
      },
    });

    expect(passwordOnly.response.status).toBe(403);
    expect(passwordOnly.error).toMatchObject({ code: 'REAUTHENTICATION_FAILED' });
    expect(withCode.response.status).toBe(204);
  });

  it('changes the password, signs the other Devices out, and notifies the user', async () => {
    const { email, user } = await passwordUser(omniva);
    const otherDevice = omniva.visitor();
    await otherDevice.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

    const { response } = await user.api.POST('/v1/security/password', {
      body: { password: PASSWORD, newPassword: NEW_PASSWORD },
    });
    const withNew = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email, password: NEW_PASSWORD } });

    expect(response.status).toBe(204);
    expect(withNew.response.status).toBe(204);
    expect((await user.api.GET('/v1/session')).response.status).toBe(200);
    expect((await otherDevice.api.GET('/v1/session')).response.status).toBe(401);
    await expect
      .poll(() => subjectsTo(omniva, email))
      .toContain('Your Omniva password was changed');
    expect(await securityLogKinds(user)).toContain('password-changed');
  });

  it('changes the email address once the new address confirms it, and tells the old one', async () => {
    const { email, user } = await passwordUser(omniva);
    const newAddress = newEmail();

    const requested = await user.api.POST('/v1/security/email', {
      body: { password: PASSWORD, newEmail: newAddress },
    });
    const token = await tokenInEmail(omniva, newAddress, CONFIRM_NEW_ADDRESS);
    const confirmed = await user.api.POST('/v1/auth/email-verification', { body: { token } });
    const { data: session } = await user.api.GET('/v1/session');

    expect(requested.response.status).toBe(202);
    expect(confirmed.response.status).toBe(204);
    expect(session?.user.email).toBe(newAddress);
    await expect
      .poll(() => subjectsTo(omniva, email))
      .toContain('Your Omniva email address was changed');
    expect(await securityLogKinds(user)).toContain('email-changed');
    const withNewAddress = await omniva
      .visitor()
      .api.POST('/v1/auth/sign-in', { body: { email: newAddress, password: PASSWORD } });
    expect(withNewAddress.response.status).toBe(204);
  });

  it('answers a change to an address someone else uses as if it went through, and changes nothing', async () => {
    const { user } = await passwordUser(omniva);
    const other = await passwordUser(omniva);

    const { response } = await user.api.POST('/v1/security/email', {
      body: { password: PASSWORD, newEmail: other.email },
    });

    expect(response.status).toBe(202);
    expect(await subjectsTo(omniva, other.email)).not.toContain(CONFIRM_NEW_ADDRESS);
  });
});
