import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  accountHolder,
  passwordGivenOnNewDevice,
  securityLogKinds,
  signedInWithApp,
  subjectsTo,
  turnOnTwoFactor,
  twoFactorUser,
} from './support/account-security.js';
import { AuthenticatorApp } from './support/authenticator-app.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD } from './support/users.js';

/** Omniva hands out ten Recovery codes at a time. */
const RECOVERY_CODES = 10;

describe('two-factor sign-in with an authenticator app and Recovery codes', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('sets up an authenticator app from a link and turns two-factor sign-in on once the app’s code confirms it', async () => {
    const { user } = await accountHolder(omniva);

    const { data: setup } = await user.api.POST('/v1/account/two-factor/setup', {
      body: { password: PASSWORD },
    });
    const { data: beforeConfirming } = await user.api.GET('/v1/account/security');
    const app = new AuthenticatorApp(setup?.setupUri ?? '');
    const confirmed = await user.api.POST('/v1/account/two-factor/confirmation', {
      body: { code: app.code() },
    });
    const { data: afterConfirming } = await user.api.GET('/v1/account/security');

    expect(setup?.setupUri).toMatch(/^otpauth:\/\/totp\/Omniva:/);
    expect(setup?.secret).toMatch(/^[A-Z2-7]+$/);
    expect(setup?.recoveryCodes).toHaveLength(RECOVERY_CODES);
    expect(beforeConfirming?.twoFactor).toEqual({ isOn: false, recoveryCodesLeft: 0 });
    expect(confirmed.response.status).toBe(204);
    expect(afterConfirming?.twoFactor).toEqual({ isOn: true, recoveryCodesLeft: RECOVERY_CODES });
  });

  it('keeps two-factor sign-in off when the code does not match the app', async () => {
    const { user } = await accountHolder(omniva);
    await user.api.POST('/v1/account/two-factor/setup', { body: { password: PASSWORD } });

    const { error, response } = await user.api.POST('/v1/account/two-factor/confirmation', {
      body: { code: '000000' },
    });
    const { data } = await user.api.GET('/v1/account/security');

    expect(response.status).toBe(400);
    expect(error).toMatchObject({ code: 'INVALID_CODE' });
    expect(data?.twoFactor.isOn).toBe(false);
  });

  it('asks for the app’s code after the password, and signs in only once it is given', async () => {
    const holder = await twoFactorUser(omniva);
    const device = omniva.visitor();

    const passwordStep = await device.api.POST('/v1/auth/sign-in', {
      body: { email: holder.email, password: PASSWORD },
    });
    const beforeCode = await device.api.GET('/v1/session');
    const codeStep = await device.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'authenticator', code: holder.app.code() },
    });
    const afterCode = await device.api.GET('/v1/session');

    expect(passwordStep.response.status).toBe(202);
    expect(passwordStep.data).toEqual({ secondFactorRequired: true });
    expect(beforeCode.response.status).toBe(401);
    expect(codeStep.response.status).toBe(204);
    expect(afterCode.data?.user.email).toBe(holder.email);
  });

  it('refuses a code the app no longer shows', async () => {
    const holder = await twoFactorUser(omniva);
    const device = await passwordGivenOnNewDevice(omniva, holder.email);

    const { error, response } = await device.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'authenticator', code: holder.app.staleCode() },
    });

    expect(response.status).toBe(401);
    expect(error).toMatchObject({ code: 'INVALID_SECOND_FACTOR' });
    expect((await device.api.GET('/v1/session')).response.status).toBe(401);
  });

  it('refuses a code from a browser that never gave the password', async () => {
    const holder = await twoFactorUser(omniva);

    const { error, response } = await omniva.visitor().api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'authenticator', code: holder.app.code() },
    });

    expect(response.status).toBe(401);
    expect(error).toMatchObject({ code: 'SIGN_IN_NOT_STARTED' });
  });

  it('lets a Recovery code stand in for the app, once, and says how many are left', async () => {
    const holder = await twoFactorUser(omniva);
    const [code = ''] = holder.recoveryCodes;

    const first = await passwordGivenOnNewDevice(omniva, holder.email);
    const used = await first.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'recovery-code', code },
    });
    const again = await passwordGivenOnNewDevice(omniva, holder.email);
    const reused = await again.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'recovery-code', code },
    });
    const { data } = await first.api.GET('/v1/account/security');

    expect(used.response.status).toBe(204);
    expect(reused.response.status).toBe(401);
    expect(data?.twoFactor.recoveryCodesLeft).toBe(RECOVERY_CODES - 1);
  });

  it('renews the Recovery codes, after which the old ones no longer work', async () => {
    const holder = await twoFactorUser(omniva);

    const { data: renewed, response } = await holder.user.api.POST(
      '/v1/account/two-factor/recovery-codes',
      {
        body: {
          password: PASSWORD,
          secondFactor: { method: 'authenticator', code: holder.app.code() },
        },
      },
    );
    const device = await passwordGivenOnNewDevice(omniva, holder.email);
    const withOldCode = await device.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'recovery-code', code: holder.recoveryCodes[0] ?? '' },
    });
    const withNewCode = await device.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'recovery-code', code: renewed?.recoveryCodes[0] ?? '' },
    });

    expect(response.status).toBe(200);
    expect(renewed?.recoveryCodes).toHaveLength(RECOVERY_CODES);
    expect(renewed?.recoveryCodes).not.toContain(holder.recoveryCodes[0]);
    expect(withOldCode.response.status).toBe(401);
    expect(withNewCode.response.status).toBe(204);
  });

  it('turns two-factor sign-in off, after which the password alone signs in', async () => {
    const holder = await twoFactorUser(omniva);

    const { response } = await holder.user.api.POST('/v1/account/two-factor/turn-off', {
      body: {
        password: PASSWORD,
        secondFactor: { method: 'authenticator', code: holder.app.code() },
      },
    });
    const device = omniva.visitor();
    const signIn = await device.api.POST('/v1/auth/sign-in', {
      body: { email: holder.email, password: PASSWORD },
    });

    expect(response.status).toBe(204);
    expect(signIn.response.status).toBe(204);
  });

  it('keeps the user signed in on the Device where they turned two-factor sign-in on', async () => {
    const holder = await accountHolder(omniva);

    await turnOnTwoFactor(holder.user);
    const { data } = await holder.user.api.GET('/v1/session');

    expect(data?.user.email).toBe(holder.email);
  });

  it('announces each change to two-factor sign-in by email and in the Security log', async () => {
    const holder = await twoFactorUser(omniva);
    const device = await passwordGivenOnNewDevice(omniva, holder.email);
    await device.api.POST('/v1/auth/sign-in/second-factor', {
      body: { method: 'recovery-code', code: holder.recoveryCodes[0] ?? '' },
    });
    await holder.user.api.POST('/v1/account/two-factor/recovery-codes', {
      body: {
        password: PASSWORD,
        secondFactor: { method: 'authenticator', code: holder.app.code() },
      },
    });
    await holder.user.api.POST('/v1/account/two-factor/turn-off', {
      body: {
        password: PASSWORD,
        secondFactor: { method: 'authenticator', code: holder.app.code() },
      },
    });

    await expect
      .poll(() => subjectsTo(omniva, holder.email))
      .toEqual(
        expect.arrayContaining([
          'Two-factor sign-in is on for your Omniva account',
          'A recovery code was used to sign in to Omniva',
          'New recovery codes for your Omniva account',
          'Two-factor sign-in is off for your Omniva account',
        ]),
      );
    expect(await securityLogKinds(holder.user)).toEqual(
      expect.arrayContaining([
        'two-factor-turned-on',
        'recovery-code-used',
        'recovery-codes-renewed',
        'two-factor-turned-off',
      ]),
    );
  });

  it('asks for the Second factor again on every new Device', async () => {
    const holder = await twoFactorUser(omniva);

    const first = await signedInWithApp(omniva, holder);
    const second = await passwordGivenOnNewDevice(omniva, holder.email);

    expect((await first.api.GET('/v1/session')).data?.user.email).toBe(holder.email);
    expect((await second.api.GET('/v1/session')).response.status).toBe(401);
  });
});
