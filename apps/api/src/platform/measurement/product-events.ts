import { Injectable } from '@nestjs/common';
import type { ProductEventName } from '@omniva/domain-rules';
import { Clock } from '../clock/clock.js';
import type { DatabaseTransaction } from '../database/database-transaction.js';

/** A Product event to note (GLOSSARY.md): fixed names and random ids only, never content. */
export interface ProductEvent {
  readonly name: ProductEventName;
  /** The user it is by, who must be the one the transaction acts for; omitted for no one. */
  readonly userId?: string;
  /** The record it is about; the event is deleted with it. */
  readonly recordId?: string;
  /** The record at a link's other end; the event is deleted with it too. */
  readonly otherRecordId?: string;
  /** The file it is about; the event is deleted with it. */
  readonly fileId?: string;
  /** A fixed name that tells it apart, such as a capture's channel. */
  readonly detail?: string;
  /**
   * What makes it happen only once, such as the user and the month for activity in a month:
   * the same event noted again with the same parts is kept once.
   */
  readonly once?: readonly string[];
}

/** Between the parts of a key that keeps an event once. */
const ONCE_KEY_SEPARATOR = ':';

/**
 * Notes Product events (spec, Measurement) inside the transaction of what they measure, so an
 * event is kept exactly when its change is. The application can only add them: row-level
 * security lets no one read them back but the measurement report. An event about a record or a
 * file is deleted with it, so a deletion leaves nothing of what was deleted (ADR 0004).
 */
@Injectable()
export class ProductEvents {
  constructor(private readonly clock: Clock) {}

  async note(transaction: DatabaseTransaction, ...events: readonly ProductEvent[]): Promise<void> {
    if (events.length === 0) return;
    const occurredAt = this.clock.now();
    await transaction.productEvent.createMany({
      data: events.map(({ once, ...event }) => ({
        ...event,
        occurredAt,
        ...(once !== undefined && {
          onceKey: [event.name, ...once].join(ONCE_KEY_SEPARATOR),
        }),
      })),
      skipDuplicates: true,
    });
  }
}
