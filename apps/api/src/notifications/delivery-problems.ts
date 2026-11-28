import { Injectable } from '@nestjs/common';
import type { DeliveryProblemKind } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import type { UserAddress } from './user-address.js';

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

  /**
   * An email to the address failed for good: refused by the mail server, or bounced. Safe to
   * repeat, as when the provider reports one bounce twice: the problem dates from the first.
   */
  async recordFailure({ userId, address }: UserAddress, kind: DeliveryProblemKind): Promise<void> {
    await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.upsert({
        where: { userId_address: { userId, address } },
        create: { userId, address, kind, firstFailedAt: this.clock.now() },
        update: { kind },
      }),
    );
  }

  /** A mail server took an email to the address, which answers its own refusal of it. */
  async addressAccepted(address: UserAddress): Promise<void> {
    await this.clear(address, ['refused']);
  }

  /**
   * The provider reports an email delivered to the address, which answers any problem: a bounce
   * comes after a server took the email, so only a delivery answers one.
   */
  async emailDelivered(address: UserAddress): Promise<void> {
    await this.clear(address, ['refused', 'bounced']);
  }

  async problemOf({ userId, address }: UserAddress): Promise<DeliveryProblem | undefined> {
    const problem = await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.findUnique({
        where: { userId_address: { userId, address } },
        select: { kind: true, firstFailedAt: true },
      }),
    );
    return problem === null ? undefined : { kind: problem.kind, since: problem.firstFailedAt };
  }

  private async clear(
    { userId, address }: UserAddress,
    answered: DeliveryProblemKind[],
  ): Promise<void> {
    await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.deliveryProblem.deleteMany({ where: { userId, address, kind: { in: answered } } }),
    );
  }
}
