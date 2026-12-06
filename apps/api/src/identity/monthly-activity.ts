import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { errorName } from '../platform/errors/error-name.js';
import { ProductEvents } from '../platform/measurement/product-events.js';

/** `YYYY-MM` is the first seven characters of an ISO instant: the calendar month in UTC. */
const MONTH_LENGTH = 'YYYY-MM'.length;

/**
 * Notes a user active once in each calendar month they use Omniva (M8, monthly return), and
 * never more often: how often they come is no measure of success (M8.4). Each API process
 * remembers who it noted this month, so a request costs a database write only the first time.
 */
@Injectable()
export class MonthlyActivity {
  private readonly logger = new Logger(MonthlyActivity.name);
  private month = '';
  private readonly notedThisMonth = new Set<string>();

  constructor(
    private readonly database: ScopedDatabase,
    private readonly productEvents: ProductEvents,
    private readonly clock: Clock,
  ) {}

  /** Never fails the request: a missed note only undercounts a measure. */
  async noteActive(userId: string): Promise<void> {
    const month = this.clock.now().toISOString().slice(0, MONTH_LENGTH);
    if (month !== this.month) {
      this.month = month;
      this.notedThisMonth.clear();
    }
    if (this.notedThisMonth.has(userId)) return;
    try {
      await this.database.$scopedTransaction({ userId }, (transaction) =>
        this.productEvents.note(transaction, {
          name: 'active-in-month',
          userId,
          onceKey: `active-in-month:${userId}:${month}`,
        }),
      );
      this.notedThisMonth.add(userId);
    } catch (error) {
      this.logger.warn(`A user's activity this month was not noted: ${errorName(error)}`);
    }
  }
}
