import { randomInt } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { PASSWORD, newEmail } from './support/users.js';

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SIGN_UPS_PER_ADDRESS_PER_DAY = 3;
const SIGN_UPS_PER_DAY_SITE_WIDE = 50;
const REDIS_AWAY = 'redis://127.0.0.1:1';
const LIMIT_REACHED = { code: 'SIGN_UP_LIMIT_REACHED' };

/**
 * Daily counters outlive a test run (in Redis for a day, in PostgreSQL for good, since the
 * clock is frozen), so each test starts on a day of its own that no earlier run counted in.
 */
function onADayOfItsOwn(omniva: OmnivaHarness): void {
  omniva.clock.setTo(new Date(Date.UTC(2100, 0, 1) + randomInt(0, 36_500) * ONE_DAY_MS));
}

async function signUpFrom(omniva: OmnivaHarness, clientAddress?: string) {
  const visitor = omniva.visitor(clientAddress === undefined ? {} : { clientAddress });
  return visitor.api.POST('/v1/auth/sign-up', { body: { email: newEmail(), password: PASSWORD } });
}

describe('limits on how many accounts are made in a day', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      environment: { SITE_SIGN_UPS_PER_DAY: String(SIGN_UPS_PER_DAY_SITE_WIDE) },
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('lets one internet address sign up three times a day, then says to try again tomorrow', async () => {
    onADayOfItsOwn(omniva);
    const address = '203.0.113.7';

    const statuses = [];
    for (let attempt = 0; attempt < SIGN_UPS_PER_ADDRESS_PER_DAY; attempt += 1) {
      statuses.push((await signUpFrom(omniva, address)).response.status);
    }
    const fourth = await signUpFrom(omniva, address);

    expect(statuses).toEqual([202, 202, 202]);
    expect(fourth.response.status).toBe(429);
    expect(fourth.error).toMatchObject(LIMIT_REACHED);
  });

  it('lets that address sign up again the next day', async () => {
    onADayOfItsOwn(omniva);
    const address = '203.0.113.8';
    for (let attempt = 0; attempt <= SIGN_UPS_PER_ADDRESS_PER_DAY; attempt += 1) {
      await signUpFrom(omniva, address);
    }

    omniva.clock.advanceBy(ONE_DAY_MS);

    expect((await signUpFrom(omniva, address)).response.status).toBe(202);
  });

  it('stops every address once fifty accounts have been made in a day, protecting the email quota', async () => {
    onADayOfItsOwn(omniva);

    const statuses = [];
    // Each from an address of its own, so only the site-wide cap can stop them.
    for (let attempt = 0; attempt < SIGN_UPS_PER_DAY_SITE_WIDE; attempt += 1) {
      statuses.push((await signUpFrom(omniva)).response.status);
    }
    const fiftyFirst = await signUpFrom(omniva);

    expect(statuses).toEqual(Array(SIGN_UPS_PER_DAY_SITE_WIDE).fill(202));
    expect(fiftyFirst.response.status).toBe(429);
    expect(fiftyFirst.error).toMatchObject(LIMIT_REACHED);
  });

  it('does not count a sign-up that its own address was refused toward the site-wide cap', async () => {
    onADayOfItsOwn(omniva);
    const greedy = '203.0.113.9';
    // 3 count; the 10 refused after them must not, or the 47 left would be gone.
    for (let attempt = 0; attempt < SIGN_UPS_PER_ADDRESS_PER_DAY + 10; attempt += 1) {
      await signUpFrom(omniva, greedy);
    }

    const statuses = [];
    for (
      let attempt = 0;
      attempt < SIGN_UPS_PER_DAY_SITE_WIDE - SIGN_UPS_PER_ADDRESS_PER_DAY;
      attempt += 1
    ) {
      statuses.push((await signUpFrom(omniva)).response.status);
    }

    expect(statuses).toEqual(
      Array(SIGN_UPS_PER_DAY_SITE_WIDE - SIGN_UPS_PER_ADDRESS_PER_DAY).fill(202),
    );
  });
});

describe('the same limits while Redis is away', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      environment: { REDIS_URL: REDIS_AWAY, SITE_SIGN_UPS_PER_DAY: '5' },
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('still limits one internet address, counting in PostgreSQL', async () => {
    onADayOfItsOwn(omniva);
    const address = '203.0.113.10';

    const statuses = [];
    for (let attempt = 0; attempt <= SIGN_UPS_PER_ADDRESS_PER_DAY; attempt += 1) {
      statuses.push((await signUpFrom(omniva, address)).response.status);
    }

    expect(statuses).toEqual([202, 202, 202, 429]);
  });

  it('still stops every address at the site-wide cap', async () => {
    onADayOfItsOwn(omniva);

    const statuses = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      statuses.push((await signUpFrom(omniva)).response.status);
    }

    expect(statuses).toEqual([202, 202, 202, 202, 202, 429]);
  });
});
