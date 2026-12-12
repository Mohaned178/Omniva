import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAIL_ARRIVAL_TIMEOUT_MS } from './support/mail-catcher.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { subjectsTo } from './support/sign-in-security.js';
import { PASSWORD, newEmail, verifiedUser, verificationTokenFor } from './support/users.js';
import { untilNextSecond } from './support/until-next-second.js';

const VERIFY_SUBJECT = 'Verify your email address for Omniva';

describe('asking for the verification link again', () => {
  let omniva: OmnivaHarness;
  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('sends a fresh link to an address that has not verified, and that link verifies it', async () => {
    const email = newEmail();
    const visitor = omniva.visitor();
    await visitor.api.POST('/v1/auth/sign-up', { body: { email, password: PASSWORD } });
    await omniva.mail.waitForMessageTo(email, { subject: VERIFY_SUBJECT });
    await untilNextSecond();

    const asked = await visitor.api.POST('/v1/auth/email-verification/resend', {
      body: { email },
    });

    expect(asked.response.status).toBe(202);
    await expect
      .poll(async () => (await subjectsTo(omniva, email)).filter((s) => s === VERIFY_SUBJECT), {
        timeout: MAIL_ARRIVAL_TIMEOUT_MS,
      })
      .toHaveLength(2);
    const token = await verificationTokenFor(omniva, email);
    const verified = await visitor.api.POST('/v1/auth/email-verification', { body: { token } });
    expect(verified.response.status).toBe(204);
  });

  it('answers an unknown or verified address exactly as an unverified one, and sends nothing', async () => {
    const unverified = newEmail();
    await omniva
      .visitor()
      .api.POST('/v1/auth/sign-up', { body: { email: unverified, password: PASSWORD } });
    const verified = await verifiedUser(omniva);
    const unknown = newEmail();
    const before = (await subjectsTo(omniva, verified)).length;

    const answers = [];
    for (const email of [unverified, verified, unknown]) {
      const { response } = await omniva
        .visitor()
        .api.POST('/v1/auth/email-verification/resend', { body: { email } });
      answers.push({ status: response.status, body: await response.text() });
    }
    await omniva.mail.waitForMessageTo(unverified, { subject: VERIFY_SUBJECT });

    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    expect(await omniva.mail.messagesTo(unknown)).toEqual([]);
    expect((await subjectsTo(omniva, verified)).length).toBe(before);
  });

  it('refuses a malformed address', async () => {
    const { response } = await omniva
      .visitor()
      .api.POST('/v1/auth/email-verification/resend', { body: { email: 'not an address' } });

    expect(response.status).toBe(400);
  });

  it('limits requests from one internet address, and links sent to one address', async () => {
    const email = newEmail();
    const visitor = omniva.visitor();
    await visitor.api.POST('/v1/auth/sign-up', { body: { email, password: PASSWORD } });
    await omniva.mail.waitForMessageTo(email, { subject: VERIFY_SUBJECT });

    const statuses = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const { response } = await visitor.api.POST('/v1/auth/email-verification/resend', {
        body: { email },
      });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(202));
    expect(statuses.at(-1)).toBe(429);
    // The sign-up's own link plus at most three more: more would only flood the inbox. (A
    // request in the same second as another makes the same link, which is queued once.)
    const verificationEmails = async () =>
      (await subjectsTo(omniva, email)).filter((s) => s === VERIFY_SUBJECT).length;
    await expect.poll(verificationEmails).toBeGreaterThanOrEqual(2);
    expect(await verificationEmails()).toBeLessThanOrEqual(4);
  });
});
