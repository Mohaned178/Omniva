import { randomInt } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eicarTestFile, PDF_BYTES, scannedFile } from './support/files.js';
import {
  aNewMailbox,
  arrives,
  inboxOf,
  HARNESS_START,
  newForwarder,
  verifiedSender,
} from './support/forwarding.js';
import { OmnivaHarness } from './support/omniva-harness.js';

const EMAILS_PER_ADDRESS_PER_HOUR = 30;
const HOUR_MS = 60 * 60 * 1000;
const NOT_THE_PROVIDERS_KEY = 'an intruder does not have the provider key';
const A_NEWSLETTER_BODY_BYTES = 300_000;
const UNREACHABLE_REDIS_URL = 'redis://127.0.0.1:1';
const EMAILS_IN_TOTAL_PER_MINUTE = 600;
const MINUTE_MS = 60 * 1000;
const MINUTES_TO_CHOOSE_FROM = 1_000_000;
const MORE_THAN_AN_INBOX_HOLDS = 6000;
const LOTS_OF_EMAIL_TIMEOUT_MS = 120_000;

/**
 * Forwarded email, posted to the intake webhook as the mail provider posts it (spec F71–F74;
 * GLOSSARY.md, Forwarding address, Verified sender, Capture): who it is accepted from, what it
 * becomes, and what happens when too much of it arrives.
 */
describe('Email intake', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  describe('a forwarded email', () => {
    it('becomes a Capture in the Inbox of the user whose address it was sent to', async () => {
      const forwarder = await newForwarder(omniva);

      const response = await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Your booking is confirmed',
        body: 'Seat 14A, gate 3.',
      });
      const [capture, ...others] = await inboxOf(forwarder);

      expect(response.status).toBe(204);
      expect(others).toEqual([]);
      expect(capture?.text).toBe('Your booking is confirmed\n\nSeat 14A, gate 3.');
      expect(capture?.email).toEqual({
        sender: forwarder.email,
        subject: 'Your booking is confirmed',
      });
      expect(capture?.capturedAt).toBe(omniva.clock.now().toISOString());
    });

    it('is accepted from an address the user added and verified, however it is written', async () => {
      const forwarder = await newForwarder(omniva);
      const work = await verifiedSender(omniva, forwarder);

      await arrives(omniva, forwarder, {
        from: `"Pat Smith" <${work.toUpperCase()}>`,
        subject: 'From work',
      });

      expect((await inboxOf(forwarder)).map(({ email }) => email?.subject)).toEqual(['From work']);
    });

    it('is discarded when it comes from an address the user has not verified', async () => {
      const forwarder = await newForwarder(omniva);
      const waiting = aNewMailbox();
      await forwarder.visitor.api.POST('/v1/email-forwarding/senders', {
        body: { address: waiting },
      });

      const fromStranger = await arrives(omniva, forwarder, {
        from: aNewMailbox(),
        subject: 'Buy now',
      });
      const fromWaiting = await arrives(omniva, forwarder, {
        from: waiting,
        subject: 'Not yet verified',
      });

      expect([fromStranger.status, fromWaiting.status]).toEqual([204, 204]);
      expect(await inboxOf(forwarder)).toEqual([]);
    });

    it('goes by who sent it to Omniva, not by the From header anyone can write', async () => {
      const forwarder = await newForwarder(omniva);

      await arrives(omniva, forwarder, {
        from: forwarder.email,
        envelopeSender: aNewMailbox(),
        subject: 'Written to look like it is from the user',
      });

      expect(await inboxOf(forwarder)).toEqual([]);
    });

    it('stops being accepted from an address once the user removes it', async () => {
      const forwarder = await newForwarder(omniva);
      const work = await verifiedSender(omniva, forwarder);
      await arrives(omniva, forwarder, { from: work, subject: 'Before removal' });
      const { data } = await forwarder.visitor.api.GET('/v1/email-forwarding');
      const sender = data?.senders.find(({ address }) => address === work);

      await forwarder.visitor.api.DELETE('/v1/email-forwarding/senders/{senderId}', {
        params: { path: { senderId: sender?.id ?? '' } },
      });
      await arrives(omniva, forwarder, { from: work, subject: 'After removal' });

      expect((await inboxOf(forwarder)).map(({ email }) => email?.subject)).toEqual([
        'Before removal',
      ]);
    });

    it('is discarded when it comes from another user’s verified sender, whoever it is addressed to', async () => {
      const [victim, other] = await Promise.all([newForwarder(omniva), newForwarder(omniva)]);
      const othersWork = await verifiedSender(omniva, other);

      const response = await arrives(omniva, victim, { from: othersWork, subject: 'Planted' });

      expect(response.status).toBe(204);
      expect(await inboxOf(victim)).toEqual([]);
      expect(await inboxOf(other)).toEqual([]);
    });

    it('is refused when the mail provider did not sign it, or signed it long ago', async () => {
      const forwarder = await newForwarder(omniva);

      const forged = await arrives(
        omniva,
        forwarder,
        { from: forwarder.email, subject: 'Forged' },
        { key: NOT_THE_PROVIDERS_KEY },
      );
      const stale = await arrives(
        omniva,
        forwarder,
        { from: forwarder.email, subject: 'Replayed' },
        { signedAt: new Date(omniva.clock.now().getTime() - HOUR_MS) },
      );

      expect([forged.status, stale.status]).toEqual([401, 401]);
      expect(await inboxOf(forwarder)).toEqual([]);
    });

    it('is discarded, in the same way, when it is sent to an address that belongs to no one', async () => {
      const forwarder = await newForwarder(omniva);

      const response = await arrives(omniva, forwarder, {
        from: forwarder.email,
        to: `${'0'.repeat(32)}@inbox.omniva.local`,
        subject: 'Lost',
      });

      expect(response.status).toBe(204);
      expect(await inboxOf(forwarder)).toEqual([]);
    });

    it('stops reaching the old address the moment the user changes it', async () => {
      const forwarder = await newForwarder(omniva);
      const { data: changed } = await forwarder.visitor.api.POST('/v1/email-forwarding/address');
      if (!changed) throw new Error('The address was not changed');

      await arrives(omniva, forwarder, { from: forwarder.email, subject: 'To the old address' });
      await arrives(omniva, forwarder, {
        from: forwarder.email,
        to: changed.forwardingAddress,
        subject: 'To the new one',
      });

      expect((await inboxOf(forwarder)).map(({ email }) => email?.subject)).toEqual([
        'To the new one',
      ]);
    });

    it('makes one Capture however many times the provider delivers it', async () => {
      const forwarder = await newForwarder(omniva);
      const email = { from: forwarder.email, subject: 'Receipt', messageId: '<same@mail.test>' };

      const first = await arrives(omniva, forwarder, email);
      const again = await arrives(omniva, forwarder, email);

      expect([first.status, again.status]).toEqual([204, 204]);
      expect(await inboxOf(forwarder)).toHaveLength(1);
    });

    it('makes one Capture when the provider delivers it twice at the same moment', async () => {
      const forwarder = await newForwarder(omniva);
      const email = {
        from: forwarder.email,
        subject: 'Receipt',
        messageId: '<at-once@mail.test>',
        attachments: [{ name: 'receipt.pdf', mediaType: 'application/pdf', bytes: PDF_BYTES }],
      };

      const [first, second] = await Promise.all([
        arrives(omniva, forwarder, email),
        arrives(omniva, forwarder, email),
      ]);
      const captures = await inboxOf(forwarder);

      expect([first.status, second.status]).toEqual([204, 204]);
      expect(captures).toHaveLength(1);
      expect(captures[0]?.files).toHaveLength(1);
    });

    it('is kept when its body is large, as a newsletter’s is', async () => {
      const forwarder = await newForwarder(omniva);

      const response = await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Newsletter',
        body: 'x'.repeat(A_NEWSLETTER_BODY_BYTES),
      });

      const [capture] = await inboxOf(forwarder);

      expect(response.status).toBe(204);
      expect(capture?.text).toMatch(/^Newsletter\n\nx+\n\nCut short: /);
    });

    it('says so when its text is cut because it did not fit in the Inbox', async () => {
      const forwarder = await newForwarder(omniva);

      await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Long thread',
        body: 'y'.repeat(MORE_THAN_AN_INBOX_HOLDS),
      });
      await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Short one',
        body: 'It fits.',
      });
      const texts = (await inboxOf(forwarder)).map(({ text }) => text ?? '');

      expect(texts.filter((text) => text.includes('Cut short: '))).toHaveLength(1);
      expect(texts.find((text) => text.startsWith('Short one'))).toBe('Short one\n\nIt fits.');
    });

    it('brings its attachments as files, which are scanned before they can be used', async () => {
      const forwarder = await newForwarder(omniva);

      await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Invoice',
        attachments: [
          { name: 'invoice.pdf', mediaType: 'application/pdf', bytes: PDF_BYTES },
          { name: 'virus.txt', mediaType: 'text/plain', bytes: eicarTestFile() },
        ],
      });
      const [capture] = await inboxOf(forwarder);
      const scanned = await Promise.all(
        (capture?.files ?? []).map(({ id }) =>
          scannedFile(forwarder.visitor, forwarder.workspaceId, id),
        ),
      );

      const statusByName = Object.fromEntries(scanned.map(({ name, status }) => [name, status]));
      expect(capture?.files.map(({ name }) => name).sort()).toEqual(['invoice.pdf', 'virus.txt']);
      expect(statusByName).toEqual({ 'invoice.pdf': 'available', 'virus.txt': 'infected' });
    });
  });

  describe('rate limits', () => {
    it('refuses more emails than an address should receive in an hour, and lets them in again in the next', async () => {
      const forwarder = await newForwarder(omniva);
      const statuses: number[] = [];

      for (let sent = 0; sent <= EMAILS_PER_ADDRESS_PER_HOUR; sent += 1) {
        const { status } = await arrives(omniva, forwarder, {
          from: forwarder.email,
          subject: `Mail ${String(sent)}`,
        });
        statuses.push(status);
      }
      omniva.clock.advanceBy(HOUR_MS);
      const nextHour = await arrives(omniva, forwarder, {
        from: forwarder.email,
        subject: 'Later',
      });

      expect(statuses.slice(0, EMAILS_PER_ADDRESS_PER_HOUR)).toEqual(
        Array.from({ length: EMAILS_PER_ADDRESS_PER_HOUR }, () => 204),
      );
      expect(statuses.at(-1)).toBe(429);
      expect(nextHour.status).toBe(204);
      expect(await inboxOf(forwarder)).toHaveLength(EMAILS_PER_ADDRESS_PER_HOUR + 1);
    });
  });

  describe('rate limits while Redis is away (ADR 0020)', () => {
    let withoutRedis: OmnivaHarness;

    beforeAll(async () => {
      withoutRedis = await OmnivaHarness.start({
        environment: { REDIS_URL: UNREACHABLE_REDIS_URL },
      });
    });
    afterAll(async () => {
      await withoutRedis.stop();
    });

    it('still takes in email, and still refuses what an address should not receive', async () => {
      const forwarder = await newForwarder(withoutRedis);
      const statuses: number[] = [];

      for (let sent = 0; sent <= EMAILS_PER_ADDRESS_PER_HOUR; sent += 1) {
        const { status } = await arrives(withoutRedis, forwarder, {
          from: forwarder.email,
          subject: `Mail ${String(sent)}`,
        });
        statuses.push(status);
      }

      expect(statuses.slice(0, EMAILS_PER_ADDRESS_PER_HOUR).every((status) => status === 204)).toBe(
        true,
      );
      expect(statuses.at(-1)).toBe(429);
      expect(await inboxOf(forwarder)).toHaveLength(EMAILS_PER_ADDRESS_PER_HOUR);
    });
  });

  describe('the limit on all email', () => {
    let alone: OmnivaHarness;

    beforeAll(async () => {
      alone = await OmnivaHarness.start();
    });
    afterAll(async () => {
      await alone.stop();
    });

    it(
      'refuses email once too much arrives in a minute, whoever it is for, and takes it again in the next',
      async () => {
        const forwarder = await newForwarder(alone);
        // Every harness shares Redis, so the minute is one no other test's email falls in.
        alone.clock.setTo(
          new Date(HARNESS_START.getTime() + randomInt(1, MINUTES_TO_CHOOSE_FROM) * MINUTE_MS),
        );
        const forged = { key: NOT_THE_PROVIDERS_KEY };
        const statuses: number[] = [];

        for (let sent = 0; sent <= EMAILS_IN_TOTAL_PER_MINUTE; sent += 1) {
          const { status } = await arrives(
            alone,
            forwarder,
            { from: forwarder.email, subject: 'Flood' },
            forged,
          );
          statuses.push(status);
        }
        alone.clock.advanceBy(MINUTE_MS);
        const nextMinute = await arrives(
          alone,
          forwarder,
          { from: forwarder.email, subject: 'Flood' },
          forged,
        );

        expect(
          statuses.slice(0, EMAILS_IN_TOTAL_PER_MINUTE).every((status) => status === 401),
        ).toBe(true);
        expect(statuses.at(-1)).toBe(429);
        expect(nextMinute.status).toBe(401);
      },
      LOTS_OF_EMAIL_TIMEOUT_MS,
    );
  });
});
