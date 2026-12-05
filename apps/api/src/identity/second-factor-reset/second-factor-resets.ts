import { Injectable } from '@nestjs/common';
import type { SecondFactorResetWait } from '@omniva/schemas';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { SecurityEmails } from '../security-email/security-emails.js';
import { InvalidResetLink } from '../errors/invalid-reset-link.js';
import { NoSecondFactorReset } from '../errors/no-second-factor-reset.js';
import { linkTokenHash, newLinkToken } from '../link-token.js';
import { SecurityLog } from '../security-log/security-log.js';
import { UserEmailAddresses } from '../user-email-addresses.js';

const MS_PER_HOUR = 60 * 60 * 1000;
/** The confirmation link works for an hour after it is sent. */
const CONFIRMATION_LINK_LIFETIME_MS = MS_PER_HOUR;
/**
 * The wait before two-factor sign-in is turned off (spec A12): long enough for the real user to
 * notice the announcements and cancel, if someone else asked.
 */
const WAIT_MS = 72 * MS_PER_HOUR;

/** A reset neither cancelled nor complete; a user has at most one. */
const UNDER_WAY = { cancelledAt: null, completedAt: null } as const;

/**
 * Second-factor resets (GLOSSARY.md): how a user who lost their authenticator app and their
 * Recovery codes gets back in, without letting someone who has only their password, or only
 * their inbox, take the account over. It is asked for after the password, confirmed by an
 * emailed link, announced everywhere, and completes at the first sign-in after 72 hours unless
 * cancelled.
 */
@Injectable()
export class SecondFactorResets {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
    private readonly emails: SecurityEmails,
    private readonly addresses: UserEmailAddresses,
    private readonly securityLog: SecurityLog,
  ) {}

  /**
   * Emails the user a link that confirms the reset. Asking again replaces the link; once a
   * reset is waiting, asking again changes nothing.
   */
  async request(userId: string): Promise<void> {
    const to = await this.addresses.addressOf(userId);
    if (to === undefined) return;
    const token = newLinkToken();
    const requestedAt = this.clock.now();
    await this.database.$scopedTransaction({ userId }, async (transaction) => {
      const open = await transaction.secondFactorReset.findFirst({
        where: { userId, ...UNDER_WAY },
      });
      if (open?.confirmedAt) return;
      const link = { confirmationHash: linkTokenHash(token), requestedAt };
      if (open) {
        await transaction.secondFactorReset.update({ where: { id: open.id }, data: link });
      } else {
        await transaction.secondFactorReset.create({ data: { userId, ...link } });
      }
      await this.emails.sendWithin(transaction, to, { kind: 'second-factor-reset-link', token });
    });
  }

  /** Starts the wait, from the emailed link, and announces it with a link that cancels it. */
  async confirm(token: string): Promise<SecondFactorResetWait> {
    const reset = await this.findByLink({ confirmationHash: linkTokenHash(token) });
    const now = this.clock.now();
    const isExpired = now.getTime() - reset.requestedAt.getTime() > CONFIRMATION_LINK_LIFETIME_MS;
    if (isExpired) throw invalidLink();

    const completesAt = new Date(now.getTime() + WAIT_MS);
    const cancellationToken = newLinkToken();
    await this.database.$scopedTransaction({ userId: reset.userId }, async (transaction) => {
      const { count } = await transaction.secondFactorReset.updateMany({
        where: { id: reset.id, confirmationHash: linkTokenHash(token), ...UNDER_WAY },
        data: {
          confirmationHash: null,
          confirmedAt: now,
          completesAt,
          cancellationHash: linkTokenHash(cancellationToken),
        },
      });
      if (count === 0) throw invalidLink();
      await this.securityLog.recordWithin(transaction, reset.userId, {
        kind: 'second-factor-reset-started',
        notice: {
          secondFactorReset: { completesAt: completesAt.toISOString(), cancellationToken },
        },
      });
    });
    return { completesAt: completesAt.toISOString() };
  }

  /** Cancels the user's reset from a signed-in Device. */
  async cancel(userId: string, device: string): Promise<void> {
    const cancelled = await this.database.$scopedTransaction({ userId }, (transaction) =>
      this.cancelWithin(transaction, userId, device),
    );
    if (!cancelled) throw new NoSecondFactorReset('No two-factor reset is under way.');
  }

  /** Cancels a reset from the link in its announcement, without signing in. */
  async cancelByLink(token: string, device: string): Promise<void> {
    const reset = await this.findByLink({ cancellationHash: linkTokenHash(token) });
    const cancelled = await this.database.$scopedTransaction(
      { userId: reset.userId },
      (transaction) => this.cancelWithin(transaction, reset.userId, device),
    );
    if (!cancelled) throw invalidLink();
  }

  /**
   * The reset waiting to complete, which every Device announces. One whose wait is over
   * completes now, so no Device announces a time already past.
   */
  async pendingFor(userId: string): Promise<SecondFactorResetWait | null> {
    const waiting = await this.database.$scopedTransaction({ userId }, (transaction) =>
      transaction.secondFactorReset.findFirst({
        where: { userId, ...UNDER_WAY, completesAt: { not: null } },
        select: { completesAt: true },
      }),
    );
    if (!waiting?.completesAt) return null;
    if (waiting.completesAt <= this.clock.now()) {
      await this.completeIfDue(userId);
      return null;
    }
    return { completesAt: waiting.completesAt.toISOString() };
  }

  /**
   * Completes the user's reset if its wait is over, turning two-factor sign-in off; true if it
   * did. Called when the user signs in with their password, or when a signed-in Device looks
   * at the reset, so the reset takes effect then; `device` is where, when it was a sign-in.
   */
  async completeIfDue(userId: string, device?: string): Promise<boolean> {
    const now = this.clock.now();
    return this.database.$scopedTransaction({ userId }, async (transaction) => {
      const { count } = await transaction.secondFactorReset.updateMany({
        where: { userId, ...UNDER_WAY, completesAt: { lte: now } },
        data: { completedAt: now },
      });
      if (count === 0) return false;
      // Better Auth's two-factor rows belong to Identity, like this reset.
      await transaction.twoFactor.deleteMany({ where: { userId } });
      await transaction.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } });
      await this.securityLog.recordWithin(transaction, userId, {
        kind: 'second-factor-reset-completed',
        ...(device !== undefined && { device }),
        notice: {},
      });
      return true;
    });
  }

  private async cancelWithin(
    transaction: DatabaseTransaction,
    userId: string,
    device: string,
  ): Promise<boolean> {
    const { count } = await transaction.secondFactorReset.updateMany({
      where: { userId, ...UNDER_WAY },
      data: { cancelledAt: this.clock.now() },
    });
    if (count === 0) return false;
    await this.securityLog.recordWithin(transaction, userId, {
      kind: 'second-factor-reset-cancelled',
      device,
      notice: {},
    });
    return true;
  }

  /** A reset still under way whose link carries the token; the link names no user. */
  private async findByLink(where: { confirmationHash: string } | { cancellationHash: string }) {
    const reset = await this.database.$scopedTransaction(
      { task: 'second-factor-reset.find' },
      (transaction) =>
        transaction.secondFactorReset.findFirst({
          where: { ...where, ...UNDER_WAY },
          select: { id: true, userId: true, requestedAt: true },
        }),
    );
    if (reset === null) throw invalidLink();
    return reset;
  }
}

function invalidLink(): InvalidResetLink {
  return new InvalidResetLink('The link is not valid any more.');
}
