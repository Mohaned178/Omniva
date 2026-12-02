import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountHolder, securityLogKinds, subjectsTo } from './support/account-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD } from './support/users.js';

const CHROME_ON_ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const NEW_SIGN_IN = 'New sign-in to your Omniva account';

describe('Devices and the Security log', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('lists every Device the user is signed in on, naming its browser and system', async () => {
    const { email, user } = await accountHolder(omniva);
    const phone = omniva.visitor({ userAgent: CHROME_ON_ANDROID });
    await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

    const { data } = await user.api.GET('/v1/account/devices');

    expect(data?.map(({ description, isThisDevice }) => ({ description, isThisDevice }))).toEqual(
      expect.arrayContaining([
        { description: 'Firefox on Windows', isThisDevice: true },
        { description: 'Chrome on Android', isThisDevice: false },
      ]),
    );
  });

  it('logs a full export in the Security log and emails its user, as the export records it', async () => {
    const { email, user } = await accountHolder(omniva);
    const { data: session } = await user.api.GET('/v1/session');

    await omniva.recordFullExport(session?.user.id ?? '', 'Firefox on Windows');

    expect(await securityLogKinds(user)).toContain('full-export-made');
    const notice = await omniva.mail.waitForMessageTo(email, {
      subject: 'A full export of your Omniva data was made',
    });
    expect(notice.text).toContain('Firefox on Windows');
  });

  it('signs one other Device out', async () => {
    const { email, user } = await accountHolder(omniva);
    const phone = omniva.visitor({ userAgent: CHROME_ON_ANDROID });
    await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    const { data: devices } = await user.api.GET('/v1/account/devices');
    const phoneDevice = devices?.find(({ isThisDevice }) => !isThisDevice);

    const { response } = await user.api.DELETE('/v1/account/devices/{deviceId}', {
      params: { path: { deviceId: phoneDevice?.id ?? '' } },
    });

    expect(response.status).toBe(204);
    expect((await phone.api.GET('/v1/session')).response.status).toBe(401);
    expect((await user.api.GET('/v1/session')).response.status).toBe(200);
    expect(await securityLogKinds(user)).toContain('device-signed-out');
  });

  it('signs every other Device out at once, keeping this one', async () => {
    const { email, user } = await accountHolder(omniva);
    const others = [omniva.visitor(), omniva.visitor({ userAgent: CHROME_ON_ANDROID })];
    for (const other of others) {
      await other.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    }

    const { response } = await user.api.POST('/v1/account/devices/sign-out-others');
    const { data: devices } = await user.api.GET('/v1/account/devices');

    expect(response.status).toBe(204);
    for (const other of others) {
      expect((await other.api.GET('/v1/session')).response.status).toBe(401);
    }
    expect(devices?.map(({ isThisDevice }) => isThisDevice)).toEqual([true]);
    expect(await securityLogKinds(user)).toContain('other-devices-signed-out');
  });

  it('keeps a Security log of sign-ins with their Device, newest first', async () => {
    const { email, user } = await accountHolder(omniva);
    const phone = omniva.visitor({ userAgent: CHROME_ON_ANDROID });
    await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

    const { data } = await user.api.GET('/v1/account/security-log');

    expect(data?.[0]).toEqual({
      id: expect.any(String) as string,
      kind: 'signed-in',
      device: 'Chrome on Android',
      occurredAt: omniva.clock.now().toISOString(),
    });
  });

  it('shows the Security log to no one but its user', async () => {
    const victim = await accountHolder(omniva);
    const intruder = await accountHolder(omniva);

    const { data } = await intruder.user.api.GET('/v1/account/security-log');
    const { data: devices } = await intruder.user.api.GET('/v1/account/devices');
    const { data: victimsDevices } = await victim.user.api.GET('/v1/account/devices');
    const outcome = await intruder.user.api.DELETE('/v1/account/devices/{deviceId}', {
      params: { path: { deviceId: victimsDevices?.[0]?.id ?? '' } },
    });

    const victimsIds = (victimsDevices ?? []).map(({ id }) => id);
    expect(data?.every(({ kind }) => kind === 'signed-in')).toBe(true);
    // The intruder's own two: the browser that verified their address, and this one.
    expect(devices).toHaveLength(2);
    expect(devices?.some(({ id }) => victimsIds.includes(id))).toBe(false);
    expect(outcome.response.status).toBe(404);
    expect((await victim.user.api.GET('/v1/session')).response.status).toBe(200);
  });

  it('emails the user when they sign in on a new Device, and not again on the same one', async () => {
    const { email } = await accountHolder(omniva);
    await expect.poll(() => subjectsTo(omniva, email)).toContain(NEW_SIGN_IN);
    const phone = omniva.visitor({ userAgent: CHROME_ON_ANDROID });

    await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    await expect
      .poll(async () => (await subjectsTo(omniva, email)).filter((s) => s === NEW_SIGN_IN))
      .toHaveLength(2);
    await phone.api.POST('/v1/auth/sign-out');
    await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
    const notice = await omniva.mail.waitForMessageTo(email, { subject: NEW_SIGN_IN });

    // The sign-in on the same phone again is in the log, but brings no third email.
    await expect
      .poll(async () => (await securityLogKinds(phone)).filter((k) => k === 'signed-in'))
      .toHaveLength(4);
    expect((await subjectsTo(omniva, email)).filter((s) => s === NEW_SIGN_IN)).toHaveLength(2);
    expect(notice.text).toContain('Chrome on Android');
  });
});
