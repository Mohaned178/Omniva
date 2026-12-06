import { Injectable } from '@nestjs/common';
import type { ClientProductEvent } from '@omniva/schemas';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ProductEvents, type ProductEvent } from '../platform/measurement/product-events.js';

/**
 * The Product events only the web app sees happen, as it reports them for the signed-in user
 * (spec, Measurement): the First session starting and ending, each counted once, and the
 * Starting point chosen, which is kept on no one (GLOSSARY.md, Starting point).
 */
@Injectable()
export class ReportedProductEvents {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly productEvents: ProductEvents,
  ) {}

  async note(userId: string, event: ClientProductEvent): Promise<void> {
    await this.database.$scopedTransaction({ userId }, (transaction) =>
      this.productEvents.note(transaction, productEventOf(userId, event)),
    );
  }
}

function productEventOf(userId: string, event: ClientProductEvent): ProductEvent {
  switch (event.name) {
    case 'first-session-started':
    case 'first-session-ended':
      return { name: event.name, userId, onceKey: `${event.name}:${userId}` };
    case 'starting-point-chosen':
      return { name: event.name, detail: event.startingPoint };
    default: {
      const unknown: never = event;
      throw new Error(`No such reported event: ${String(unknown)}`);
    }
  }
}
