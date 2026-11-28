import { Injectable } from '@nestjs/common';
import type { DeliveryProblemKind } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';

/** One of a user's addresses, as Omniva emails them. */
export interface Mailbox {
  readonly userId: string;
  readonly address: string;
}

/** What the user is told about emails to an address that are not getting through. */
export interface DeliveryProblem {
  readonly kind: DeliveryProblemKind;
  /** When the first email in this run of failures failed. */
  readonly since: Date;
}

/**
 * Tracks emails to a user's addresses that are not getting through (spec D53; GLOSSARY.md,
 * Delivery problem), so the user can be told and fix the address. Each user's own, so every
 * transaction is scoped to that user (ADR 0009).
 */
@Injectable()
export class DeliveryProblems {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
  ) {}

  /** An email to the address failed for good: refused by the mail server, or bounced. */
  async recordFailure({ userId, address }: Mailbox, kind: DeliveryProblemKind): Promise<void> {
    const now = this.clock.now();
    await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.upsert({
        where: { userId_address: { userId, address } },
        create: { userId, address, kind, firstFailedAt: now, lastFailedAt: now, failures: 1 },
        update: { kind, lastFailedAt: now, failures: { increment: 1 } },
      }),
    );
  }

  /**
   * Emails to the address are getting through again, as far as the evidence goes: a server
   * taking an email answers its own refusal, but only the provider's word that an email was
   * delivered answers a bounce, which comes after a server took the email.
   */
  async recordSuccess(
    { userId, address }: Mailbox,
    evidence: 'accepted' | 'delivered',
  ): Promise<void> {
    const answered: DeliveryProblemKind[] =
      evidence === 'delivered' ? ['refused', 'bounced'] : ['refused'];
    await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.deleteMany({ where: { userId, address, kind: { in: answered } } }),
    );
  }

  async problemOf({ userId, address }: Mailbox): Promise<DeliveryProblem | undefined> {
    const problem = await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.findUnique({
        where: { userId_address: { userId, address } },
        select: { kind: true, firstFailedAt: true },
      }),
    );
    return problem === null ? undefined : { kind: problem.kind, since: problem.firstFailedAt };
  }
}
