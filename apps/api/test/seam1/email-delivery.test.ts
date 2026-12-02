import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signedEmailEvent } from './support/email-events.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedEmailSender } from './support/scripted-email-sender.js';
import { testConfig } from './support/test-environment.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const REMINDER_DAY = new Date('2027-03-07T09:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const TEST_SUBJECT = 'Test notification from Omniva';
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

interface User {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
}

/**
 * Email delivery outcomes, tracked and shown to the user (spec D51, D53; GLOSSARY.md, Delivery
 * problem, Test notification): what the mail server refuses at once, what the mail provider
 * later reports bounced or delivered, and a test notification the user sends themselves.
 */
describe('Email delivery', () => {
  let omniva: OmnivaHarness;
  const workerEmail = new ScriptedEmailSender(testConfig());
  const apiEmail = new ScriptedEmailSender(testConfig());

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({
      workerEmailSender: workerEmail,
      apiEmailSender: apiEmail,
    });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newUser(): Promise<User> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, email: session.user.email, workspaceId: session.personalWorkspace.id };
  }

  async function deliveryOf({ visitor }: User) {
    const { data } = await visitor.api.GET('/v1/email-delivery');
    return data;
  }

  async function withAReminderDue(user: User): Promise<string> {
    const { data } = await user.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: user.workspaceId } },
      body: {
        typeKey: 'vehicle',
        title: 'Daily driver',
        fields: { registrationExpiresOn: '2027-03-10' },
        reminderRules: [{ keyDateField: 'registrationExpiresOn', daysBefore: 3 }],
      },
    });
    if (!data) throw new Error('The car was not created');
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  it('finds nothing wrong with a new user’s email', async () => {
    const user = await newUser();

    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it('tells the user when the mail server refuses their address, keeps the reminder in the app and stops retrying it', async () => {
    const user = await newUser();
    const recordId = await withAReminderDue(user);
    workerEmail.refuseNextSendTo(user.email);

    omniva.clock.setTo(REMINDER_DAY);
    await omniva.remindersChecked();
    for (let day = 0; day < 3; day += 1) {
      await omniva.remindersChecked();
      omniva.clock.advanceBy(DAY_MS);
    }
    const { data: attention } = await user.visitor.api.GET(
      '/v1/workspaces/{workspaceId}/key-dates/attention',
      { params: { path: { workspaceId: user.workspaceId } } },
    );

    expect(await deliveryOf(user)).toEqual({
      address: user.email,
      problem: { kind: 'refused', since: REMINDER_DAY.toISOString() },
    });
    expect(
      workerEmail.attemptsTo(user.email).filter((s) => s.startsWith('Reminder:')),
    ).toHaveLength(1);
    expect(attention?.upcoming.find((item) => item.recordId === recordId)?.remindedVia).toBe('app');
  });

  it('tells the user when the mail provider reports an email to them bounced', async () => {
    const user = await newUser();

    const response = await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'failed', severity: 'permanent', recipient: user.email },
        { signedAt: omniva.clock.now() },
      ),
    );

    expect(response.status).toBe(204);
    expect(await deliveryOf(user)).toEqual({
      address: user.email,
      problem: { kind: 'bounced', since: HARNESS_START.toISOString() },
    });
  });

  it('tells the user about a bounce the provider reports with their address in other letters', async () => {
    const user = await newUser();

    await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'failed', severity: 'permanent', recipient: user.email.toUpperCase() },
        { signedAt: omniva.clock.now() },
      ),
    );
    const whileBouncing = await deliveryOf(user);
    await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'delivered', recipient: user.email.toUpperCase() },
        { signedAt: omniva.clock.now() },
      ),
    );

    expect(whileBouncing?.problem?.kind).toBe('bounced');
    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it('counts a bounce the provider reports twice as one problem since the first', async () => {
    const user = await newUser();
    const bounce = signedEmailEvent(
      { event: 'failed', severity: 'permanent', recipient: user.email },
      { signedAt: omniva.clock.now() },
    );

    await omniva.postEmailEvent(bounce);
    omniva.clock.advanceBy(60_000);
    await omniva.postEmailEvent(bounce);

    expect(await deliveryOf(user)).toEqual({
      address: user.email,
      problem: { kind: 'bounced', since: HARNESS_START.toISOString() },
    });
  });

  it('clears the problem once the mail provider reports an email delivered', async () => {
    const user = await newUser();
    await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'failed', severity: 'permanent', recipient: user.email },
        { signedAt: omniva.clock.now() },
      ),
    );

    await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'delivered', recipient: user.email },
        { signedAt: omniva.clock.now() },
      ),
    );

    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it('leaves a temporary failure to the mail provider, which tries again itself', async () => {
    const user = await newUser();

    const response = await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'failed', severity: 'temporary', recipient: user.email },
        { signedAt: omniva.clock.now() },
      ),
    );

    expect(response.status).toBe(204);
    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it.each([
    ['not signed by the mail provider', { key: 'a key only an impostor would use' }],
    [
      'signed too long ago, as a replay would be',
      { signedAt: new Date(HARNESS_START.getTime() - FIFTEEN_MINUTES_MS - 1000) },
    ],
  ])('refuses an email event %s, changing nothing', async (_case, signature) => {
    const user = await newUser();

    const response = await omniva.postEmailEvent(
      signedEmailEvent(
        { event: 'failed', severity: 'permanent', recipient: user.email },
        signature,
      ),
    );

    expect(response.status).toBe(401);
    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it('sends a test notification at once, even during quiet hours, so the user knows email reaches them', async () => {
    const user = await newUser();
    omniva.clock.setTo(new Date('2027-03-01T23:30:00Z')); // Inside the default quiet hours.

    const { data } = await user.visitor.api.POST('/v1/email-delivery/test');
    const message = await omniva.mail.waitForMessageTo(user.email, { subject: TEST_SUBJECT });

    expect(data).toEqual({ sentTo: user.email, outcome: 'sent' });
    expect(message.subject).toBe(TEST_SUBJECT);
  });

  it('tells the user at once when their test notification is refused', async () => {
    const user = await newUser();
    apiEmail.refuseNextSendTo(user.email);

    const { data } = await user.visitor.api.POST('/v1/email-delivery/test');

    expect(data).toEqual({ sentTo: user.email, outcome: 'refused' });
    expect(await deliveryOf(user)).toEqual({
      address: user.email,
      problem: { kind: 'refused', since: HARNESS_START.toISOString() },
    });
  });

  it('says when a test notification could not be sent for now, which is no problem with the address', async () => {
    const user = await newUser();
    apiEmail.failNextSendTo(user.email);

    const { data } = await user.visitor.api.POST('/v1/email-delivery/test');

    expect(data).toEqual({ sentTo: user.email, outcome: 'failed' });
    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });

  it('clears a refusal once a test notification to the address goes through', async () => {
    const user = await newUser();
    apiEmail.refuseNextSendTo(user.email);
    await user.visitor.api.POST('/v1/email-delivery/test');

    const { data } = await user.visitor.api.POST('/v1/email-delivery/test');

    expect(data).toEqual({ sentTo: user.email, outcome: 'sent' });
    expect(await deliveryOf(user)).toEqual({ address: user.email, problem: null });
  });
});
