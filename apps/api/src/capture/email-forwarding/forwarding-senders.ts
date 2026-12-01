import { createHash, randomBytes } from 'node:crypto';
import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import type { ForwardingSender } from '@omniva/schemas';
import type { SignedInUser } from '../../identity/authentication.js';
import { UserEmailAddresses } from '../../identity/user-email-addresses.js';
import { Clock } from '../../platform/clock/clock.js';
import { AppConfig } from '../../platform/config/app-config.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { JobQueue } from '../../platform/jobs/job-queue.js';
import { RateLimiter, type RateLimit } from '../../platform/rate-limits/rate-limiter.js';
import { InvalidSenderLink } from './errors/invalid-sender-link.js';
import { SenderNotFound } from './errors/sender-not-found.js';
import { TooManySenderRequests } from './errors/too-many-sender-requests.js';
import {
  SENDER_VERIFICATION_QUEUE,
  declareSenderVerificationQueue,
  type SenderVerificationJob,
} from './sender-verification-queue.js';

/** The web page that receives the link and confirms the token with the API. */
const VERIFY_SENDER_PATH = '/verify-sender';
const TOKEN_BYTES = 32;
const LINK_VALID_DAYS = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Verification emails go to addresses the user types, so asking for them is limited: otherwise
 * Omniva could be used to send anyone a stream of email.
 */
const SENDER_REQUESTS: RateLimit = { name: 'forwarding-sender', limit: 10, windowSeconds: 86_400 };

/** The senders whose mail a user's forwarding address accepts (GLOSSARY.md, Verified sender). */
@Injectable()
export class ForwardingSenders implements OnApplicationBootstrap {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly jobs: JobQueue,
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    private readonly userEmails: UserEmailAddresses,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await declareSenderVerificationQueue(this.jobs);
  }

  /** The address the user signs in with, then the ones they added, oldest first. */
  async sendersOf(user: SignedInUser): Promise<ForwardingSender[]> {
    const added = await this.database.$scopedTransaction({ userId: user.userId }, (tx) =>
      tx.forwardingSender.findMany({
        where: { userId: user.userId },
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
        select: { id: true, address: true, verifiedAt: true },
      }),
    );
    return [
      { id: null, address: user.email, status: 'sign-in' },
      ...added.map(({ id, address, verifiedAt }) => ({
        id,
        address,
        status: verifiedAt === null ? ('pending' as const) : ('verified' as const),
      })),
    ];
  }

  /**
   * Starts verifying an address: saves it as waiting and queues the email with its link, in one
   * transaction. Asking again for a waiting address sends a fresh link and ends the old one;
   * the address the user signs in with, or one already verified, needs nothing.
   */
  async add(user: SignedInUser, address: string): Promise<ForwardingSender[]> {
    const normalized = address.trim().toLowerCase();
    if (normalized !== user.email.toLowerCase()) {
      await this.requestVerification(user.userId, normalized);
    }
    return this.sendersOf(user);
  }

  /** Confirms the address the link was sent to, for the user who follows it signed in. */
  async verify(userId: string, token: string): Promise<void> {
    const now = this.clock.now();
    await this.database.$scopedTransaction({ userId }, async (tx) => {
      const sender = await tx.forwardingSender.findUnique({
        where: { verificationHash: hashOfLinkToken(token) },
        select: { id: true, requestedAt: true },
      });
      const oldestValid = now.getTime() - LINK_VALID_DAYS * MS_PER_DAY;
      if (!sender || sender.requestedAt.getTime() < oldestValid) {
        throw new InvalidSenderLink('This link is not valid, or it has expired.');
      }
      await tx.forwardingSender.update({
        where: { id: sender.id },
        data: { verifiedAt: now, verificationHash: null },
      });
    });
  }

  /** Stops accepting mail from an address the user added, verified or not. */
  async remove(userId: string, senderId: string): Promise<void> {
    const { count } = await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.forwardingSender.deleteMany({ where: { id: senderId, userId } }),
    );
    if (count === 0) throw new SenderNotFound('No such sender.');
  }

  /**
   * Whether mail from this address (lower case) is accepted for the user: the address they
   * sign in with always is, any other only once verified. Asked by the email intake, which acts
   * for no user yet and may only read verified senders (ADR 0021).
   */
  async accepts(userId: string, sender: string): Promise<boolean> {
    const signInAddress = await this.userEmails.addressOf(userId);
    if (signInAddress?.toLowerCase() === sender) return true;
    const verified = await this.database.$scopedTransaction({ task: 'email-intake.find' }, (tx) =>
      tx.forwardingSender.findFirst({
        where: { userId, address: sender, verifiedAt: { not: null } },
        select: { id: true },
      }),
    );
    return verified !== null;
  }

  private async requestVerification(userId: string, address: string): Promise<void> {
    if (!(await this.limiter.allows(SENDER_REQUESTS, userId))) {
      throw new TooManySenderRequests('Too many verification emails lately. Try again tomorrow.');
    }
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    await this.database.$scopedTransaction({ userId }, async (tx) => {
      const existing = await tx.forwardingSender.findUnique({
        where: { userId_address: { userId, address } },
        select: { verifiedAt: true },
      });
      if (existing?.verifiedAt) return;
      const requestedAt = this.clock.now();
      const verificationHash = hashOfLinkToken(token);
      await tx.forwardingSender.upsert({
        where: { userId_address: { userId, address } },
        create: { userId, address, verificationHash, requestedAt },
        update: { verificationHash, requestedAt },
      });
      const link = new URL(VERIFY_SENDER_PATH, this.config.webOrigin);
      link.searchParams.set('token', token);
      const job: SenderVerificationJob = { to: address, verificationUrl: link.toString() };
      await this.jobs.sendWithin(tx, SENDER_VERIFICATION_QUEUE, job);
    });
  }
}

/**
 * The table keeps only this hash of a link's token, so it cannot be used to verify anything.
 * The queued email necessarily carries the link itself until it is sent, and the job is deleted
 * within the hour, as for sign-up verification emails.
 */
function hashOfLinkToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
