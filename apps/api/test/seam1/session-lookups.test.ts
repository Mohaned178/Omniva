import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accountHolder, securityLogKinds } from './support/account-security.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD } from './support/users.js';

const UNREACHABLE_REDIS_URL = 'redis://127.0.0.1:1';
/** A session lookup is kept in Redis for at most a minute (ADR 0020). */
const SESSION_LOOKUP_SECONDS = 60;

describe('session lookups, with Redis as a secondary store (ADR 0020)', () => {
  describe('while Redis is up', () => {
    let omniva: OmnivaHarness;
    beforeAll(async () => {
      omniva = await OmnivaHarness.start();
    });
    afterAll(async () => {
      await omniva.stop();
    });

    it('keeps a signed-in session’s lookup in Redis briefly, never holding its token', async () => {
      const { user } = await accountHolder(omniva);
      const { data: session } = await user.api.GET('/v1/session');
      const userId = session?.user.id ?? '';

      const entries = await omniva.redisEntries('session-lookup:*');
      const mine = entries.filter(({ value }) => value.includes(userId));
      const cookieToken = /omniva\.session_token=([^.;]+)/.exec(
        user.setCookieHeaders.join(';'),
      )?.[1];

      expect(mine).toHaveLength(1);
      expect(mine[0]?.secondsToLive).toBeGreaterThan(0);
      expect(mine[0]?.secondsToLive).toBeLessThanOrEqual(SESSION_LOOKUP_SECONDS);
      expect(cookieToken).toBeDefined();
      expect(JSON.stringify(entries)).not.toContain(cookieToken);
    });

    it('stops a signed-out Device at once, though its lookup was kept', async () => {
      const { email, user } = await accountHolder(omniva);
      const phone = omniva.visitor();
      await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });
      await phone.api.GET('/v1/session');

      await user.api.POST('/v1/account/devices/sign-out-others');

      expect((await phone.api.GET('/v1/session')).response.status).toBe(401);
    });
  });

  describe('while Redis is down', () => {
    let omniva: OmnivaHarness;
    beforeAll(async () => {
      omniva = await OmnivaHarness.start({ environment: { REDIS_URL: UNREACHABLE_REDIS_URL } });
    });
    afterAll(async () => {
      await omniva.stop();
    });

    it('signs users in and keeps them signed in from PostgreSQL alone', async () => {
      const { email, user } = await accountHolder(omniva);

      const { data } = await user.api.GET('/v1/session');

      expect(data?.user.email).toBe(email);
    });

    it('still signs a Device out at once', async () => {
      const { email, user } = await accountHolder(omniva);
      const phone = omniva.visitor();
      await phone.api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

      await user.api.POST('/v1/account/devices/sign-out-others');

      expect((await phone.api.GET('/v1/session')).response.status).toBe(401);
    });

    it('still pauses sign-in after repeated wrong passwords, counting in PostgreSQL', async () => {
      const { email, user } = await accountHolder(omniva);

      for (let attempt = 0; attempt < 5; attempt += 1) {
        await omniva
          .visitor()
          .api.POST('/v1/auth/sign-in', { body: { email, password: 'a wrong guess' } });
      }
      const { error } = await omniva
        .visitor()
        .api.POST('/v1/auth/sign-in', { body: { email, password: PASSWORD } });

      expect(error).toMatchObject({ code: 'SIGN_IN_LOCKED' });
      expect(await securityLogKinds(user)).toContain('sign-in-locked');
    });
  });
});
