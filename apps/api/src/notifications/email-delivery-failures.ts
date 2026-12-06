import { Injectable } from '@nestjs/common';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';

/**
 * Notes each email that failed to go out, by when alone, so a spike of them can be noticed
 * (spec, Operations). No address, user or message is kept: it is no one's data.
 */
@Injectable()
export class EmailDeliveryFailures {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
  ) {}

  async note(): Promise<void> {
    await this.database.$scopedTransaction({}, (tx) =>
      tx.emailDeliveryFailure.create({ data: { failedAt: this.clock.now() } }),
    );
  }

  /** How many failed from then until now, after forgetting those from before it. */
  async countSince(since: Date): Promise<number> {
    return this.database.$scopedTransaction({}, async (tx) => {
      await tx.emailDeliveryFailure.deleteMany({ where: { failedAt: { lt: since } } });
      return tx.emailDeliveryFailure.count({
        where: { failedAt: { gte: since, lte: this.clock.now() } },
      });
    });
  }
}
