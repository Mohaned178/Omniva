import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { aNewMailbox, HARNESS_START, linkTokenSentTo } from './support/forwarding.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const SENDER_REQUESTS_PER_DAY = 10;

/**
 * Setting up forwarding email (spec F71, F74; GLOSSARY.md, Forwarding address, Verified
 * sender): the user's private address and the senders it accepts. What becomes of the mail
 * itself is in email-intake.test.ts.
 */
describe('Email forwarding', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function sendersOf(user: Visitor) {
    const { data } = await user.api.GET('/v1/email-forwarding');
    return data?.senders;
  }

  describe('the forwarding address', () => {
    it('gives each user a private address of their own, the same every time they ask', async () => {
      const [first, second] = await Promise.all([signedInUser(omniva), signedInUser(omniva)]);

      const { data: firstAddress } = await first.api.GET('/v1/email-forwarding');
      const { data: again } = await first.api.GET('/v1/email-forwarding');
      const { data: secondAddress } = await second.api.GET('/v1/email-forwarding');

      expect(firstAddress?.forwardingAddress).toMatch(/^[a-z0-9]{32}@/);
      expect(again?.forwardingAddress).toBe(firstAddress?.forwardingAddress);
      expect(secondAddress?.forwardingAddress).not.toBe(firstAddress?.forwardingAddress);
    });

    it('replaces the address when the user changes it, and the old one is gone', async () => {
      const user = await signedInUser(omniva);
      const { data: before } = await user.api.GET('/v1/email-forwarding');

      const { data: changed } = await user.api.POST('/v1/email-forwarding/address');
      const { data: after } = await user.api.GET('/v1/email-forwarding');

      expect(changed?.forwardingAddress).not.toBe(before?.forwardingAddress);
      expect(after?.forwardingAddress).toBe(changed?.forwardingAddress);
    });
  });

  describe('the senders it accepts', () => {
    it('accepts the address the user signs in with from the start', async () => {
      const user = await signedInUser(omniva);
      const { user: signedIn } = await currentSessionOf(user);

      expect(await sendersOf(user)).toEqual([
        { id: null, address: signedIn.email, status: 'sign-in' },
      ]);
    });

    it('emails a link to an address the user adds, and accepts the address once the user follows it', async () => {
      const user = await signedInUser(omniva);
      const work = aNewMailbox();

      const { data: added } = await user.api.POST('/v1/email-forwarding/senders', {
        body: { address: work },
      });
      const token = await linkTokenSentTo(omniva, work);
      const waiting = await sendersOf(user);
      const response = await user.api.POST('/v1/email-forwarding/senders/verify', {
        body: { token },
      });

      expect(added?.senders.at(-1)).toMatchObject({ address: work, status: 'pending' });
      expect(waiting?.at(-1)).toMatchObject({ address: work, status: 'pending' });
      expect(response.response.status).toBe(204);
      expect((await sendersOf(user))?.at(-1)).toMatchObject({ address: work, status: 'verified' });
    });

    it('keeps an address as it is typed, whatever its letters, and takes it only once', async () => {
      const user = await signedInUser(omniva);
      const work = aNewMailbox();

      await user.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      await user.api.POST('/v1/email-forwarding/senders', {
        body: { address: work.toUpperCase() },
      });

      expect((await sendersOf(user))?.map(({ address }) => address)).toHaveLength(2);
      expect((await sendersOf(user))?.at(-1)?.address).toBe(work);
    });

    it('ends the old link when a new one is asked for', async () => {
      const user = await signedInUser(omniva);
      const work = aNewMailbox();
      await user.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      const oldToken = await linkTokenSentTo(omniva, work);

      await user.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      const oldLink = await user.api.POST('/v1/email-forwarding/senders/verify', {
        body: { token: oldToken },
      });

      expect(oldLink.response.status).toBe(400);
      expect((await sendersOf(user))?.at(-1)?.status).toBe('pending');
    });

    it('refuses a link that someone else was sent', async () => {
      const [owner, other] = await Promise.all([signedInUser(omniva), signedInUser(omniva)]);
      const work = aNewMailbox();
      await owner.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      const token = await linkTokenSentTo(omniva, work);

      const attempt = await other.api.POST('/v1/email-forwarding/senders/verify', {
        body: { token },
      });

      expect(attempt.response.status).toBe(400);
      expect((await sendersOf(owner))?.at(-1)?.status).toBe('pending');
    });

    it('refuses a link after a week', async () => {
      const user = await signedInUser(omniva);
      const work = aNewMailbox();
      await user.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      const token = await linkTokenSentTo(omniva, work);

      omniva.clock.setTo(new Date(HARNESS_START.getTime() + 8 * DAY_MS));
      const late = await user.api.POST('/v1/email-forwarding/senders/verify', { body: { token } });
      omniva.clock.setTo(HARNESS_START);

      expect(late.response.status).toBe(400);
    });

    it('stops accepting an address the user removes', async () => {
      const user = await signedInUser(omniva);
      const work = aNewMailbox();
      await user.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
      const token = await linkTokenSentTo(omniva, work);
      await user.api.POST('/v1/email-forwarding/senders/verify', { body: { token } });
      const added = (await sendersOf(user))?.at(-1);

      const removal = await user.api.DELETE('/v1/email-forwarding/senders/{senderId}', {
        params: { path: { senderId: added?.id ?? '' } },
      });

      expect(removal.response.status).toBe(204);
      expect(await sendersOf(user)).toHaveLength(1);
    });

    it('limits how many verification emails a user can have sent in a day', async () => {
      omniva.clock.setTo(HARNESS_START);
      const user = await signedInUser(omniva);
      const statuses: number[] = [];

      for (let request = 0; request <= SENDER_REQUESTS_PER_DAY; request += 1) {
        const { response } = await user.api.POST('/v1/email-forwarding/senders', {
          body: { address: aNewMailbox() },
        });
        statuses.push(response.status);
      }
      omniva.clock.advanceBy(DAY_MS);
      const nextDay = await user.api.POST('/v1/email-forwarding/senders', {
        body: { address: aNewMailbox() },
      });

      expect(statuses.slice(0, SENDER_REQUESTS_PER_DAY)).toEqual(
        Array.from({ length: SENDER_REQUESTS_PER_DAY }, () => 200),
      );
      expect(statuses.at(-1)).toBe(429);
      expect(nextDay.response.status).toBe(200);
      omniva.clock.setTo(HARNESS_START);
    });
  });
});
