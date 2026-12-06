import { Injectable } from '@nestjs/common';
import type { ProductEventName } from '@omniva/domain-rules';
import { Clock } from '../clock/clock.js';
import type { DatabaseTransaction } from '../database/database-transaction.js';

/** A Product event to note (GLOSSARY.md): fixed names and random ids only, never content. */
export interface ProductEvent {
  readonly name: ProductEventName;
  /** The user it is by, who must be the one the transaction acts for; omitted for no one. */
  readonly userId?: string;
  /** The record, file or other thing it is about, by id. */
  readonly subjectId?: string;
  /** The record at a link's other end. */
  readonly otherId?: string;
  /** A fixed name that tells it apart, such as a capture's channel. */
  readonly detail?: string;
  /** Makes an event noted again count once, such as a user's activity in a month. */
  readonly onceKey?: string;
}

/**
 * Notes Product events (spec, Measurement) inside the transaction of what they measure, so an
 * event is kept exactly when its change is. The application can only add them: row-level
 * security lets no one read them back but the measurement report.
 */
@Injectable()
export class ProductEvents {
  constructor(private readonly clock: Clock) {}

  async note(transaction: DatabaseTransaction, ...events: readonly ProductEvent[]): Promise<void> {
    if (events.length === 0) return;
    const occurredAt = this.clock.now();
    await transaction.productEvent.createMany({
      data: events.map((event) => ({ ...event, occurredAt })),
      skipDuplicates: true,
    });
  }
}
