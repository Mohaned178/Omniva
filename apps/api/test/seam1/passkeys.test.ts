import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountHolder, securityLogKinds, subjectsTo } from './support/account-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { SoftwarePasskey } from './support/software-passkey.js';
import { TEST_WEB_ORIGIN } from './support/test-environment.js';
import { PASSWORD } from './support/users.js';
import type { Visitor } from './support/visitor.js';

describe('Passkeys', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  /** Adds a passkey from the settings of a signed-in user, as their browser would. */
  async function addPasskey(user: Visitor, passkey: SoftwarePasskey, name?: string) {
    const { data: options } = await user.api.POST('/v1/account/passkeys/options', {
      body: { password: PASSWORD },
    });
    return user.api.POST('/v1/account/passkeys', {
      body: { response: passkey.register(options), ...(name && { name }) },
    });
  }

  /** Signs in with the passkey on a new Device, as its browser would. */
  async function signInWithPasskey(passkey: SoftwarePasskey) {
    const device = omniva.visitor();
    const { data: options } = await device.api.POST('/v1/auth/passkey-sign-in/options');
    const signedIn = await device.api.POST('/v1/auth/passkey-sign-in', {
      body: { response: passkey.signIn(options) },
    });
    return { device, signedIn };
  }

  it('adds a passkey to the account and lists it by name', async () => {
    const { user } = await accountHolder(omniva);

    const { data: added, response } = await addPasskey(
      user,
      new SoftwarePasskey(TEST_WEB_ORIGIN),
      'Laptop',
    );
    const { data: security } = await user.api.GET('/v1/account/security');

    expect(response.status).toBe(201);
    expect(security?.passkeys).toEqual([
      { id: added?.id, name: 'Laptop', addedAt: expect.any(String) as string },
    ]);
  });

  it('signs in with a passkey alone: no password and no Second factor', async () => {
    const { email, user } = await accountHolder(omniva);
    const passkey = new SoftwarePasskey(TEST_WEB_ORIGIN);
    await addPasskey(user, passkey);

    const { device, signedIn } = await signInWithPasskey(passkey);
    const { data: session } = await device.api.GET('/v1/session');

    expect(signedIn.response.status).toBe(204);
    expect(session?.user.email).toBe(email);
  });

  it('refuses a passkey the account does not have', async () => {
    const { signedIn, device } = await signInWithPasskey(new SoftwarePasskey(TEST_WEB_ORIGIN));

    expect(signedIn.response.status).toBe(401);
    expect(signedIn.error).toMatchObject({ code: 'PASSKEY_NOT_RECOGNISED' });
    expect((await device.api.GET('/v1/session')).response.status).toBe(401);
  });

  it('refuses a passkey answer made for another site', async () => {
    const { user } = await accountHolder(omniva);
    const passkey = new SoftwarePasskey(TEST_WEB_ORIGIN);
    await addPasskey(user, passkey);
    const phishingCopy = new SoftwarePasskey('https://omniva-login.example.test');

    const { data: options } = await user.api.POST('/v1/account/passkeys/options', {
      body: { password: PASSWORD },
    });
    const { response } = await user.api.POST('/v1/account/passkeys', {
      body: { response: phishingCopy.register(options) },
    });

    expect(response.status).toBe(400);
  });

  it('removes a passkey, after which it no longer signs in', async () => {
    const { user } = await accountHolder(omniva);
    const passkey = new SoftwarePasskey(TEST_WEB_ORIGIN);
    const { data: added } = await addPasskey(user, passkey);

    const { response } = await user.api.DELETE('/v1/account/passkeys/{passkeyId}', {
      params: { path: { passkeyId: added?.id ?? '' } },
      body: { password: PASSWORD },
    });
    const { signedIn } = await signInWithPasskey(passkey);
    const { data: security } = await user.api.GET('/v1/account/security');

    expect(response.status).toBe(204);
    expect(signedIn.response.status).toBe(401);
    expect(security?.passkeys).toEqual([]);
  });

  it('announces a passkey added or removed by email and in the Security log', async () => {
    const { email, user } = await accountHolder(omniva);
    const { data: added } = await addPasskey(user, new SoftwarePasskey(TEST_WEB_ORIGIN));
    await user.api.DELETE('/v1/account/passkeys/{passkeyId}', {
      params: { path: { passkeyId: added?.id ?? '' } },
      body: { password: PASSWORD },
    });

    await expect
      .poll(() => subjectsTo(omniva, email))
      .toEqual(
        expect.arrayContaining([
          'A passkey was added to your Omniva account',
          'A passkey was removed from your Omniva account',
        ]),
      );
    expect(await securityLogKinds(user)).toEqual(
      expect.arrayContaining(['passkey-added', 'passkey-removed']),
    );
  });
});
