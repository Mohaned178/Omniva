import { Injectable } from '@nestjs/common';
import type { PublicPage } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RateLimiter, type RateLimit } from '../platform/rate-limits/rate-limiter.js';
import { calendarDateOf } from '@omniva/domain-rules';

/**
 * Far more views than a person reading the public website makes; beyond it, views from one
 * address are not counted, so a flood cannot skew the counts.
 */
const PAGE_VIEWS_FROM_ONE_ADDRESS: RateLimit = {
  name: 'page-views',
  limit: 60,
  windowSeconds: 60,
};

/**
 * Counts views of the public website's pages, one count per page per day in UTC (spec,
 * Measurement): no cookie, no visitor, no address is kept, so it is no one's data.
 */
@Injectable()
export class PageViews {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly limits: RateLimiter,
    private readonly clock: Clock,
  ) {}

  async count(page: PublicPage, clientAddress: string): Promise<void> {
    if (!(await this.limits.allows(PAGE_VIEWS_FROM_ONE_ADDRESS, clientAddress))) return;
    const day = dateColumnOf(calendarDateOf(this.clock.now()));
    await this.database.$scopedTransaction(
      {},
      (transaction) =>
        transaction.$executeRaw`
        INSERT INTO page_view_day (day, page, views) VALUES (${day}::date, ${page}, 1)
        ON CONFLICT (day, page) DO UPDATE SET views = page_view_day.views + 1`,
    );
  }
}
