import { Injectable, Logger } from '@nestjs/common';
import { RedisClient } from '../cache/redis-client.js';
import { Clock } from '../clock/clock.js';

const KEY_PREFIX = 'emails-sent:';
/** A day's count outlives the day by a day, so a check just after midnight still reads it. */
const SECONDS_TO_LIVE = 2 * 24 * 60 * 60;
const DAY_LENGTH = 'YYYY-MM-DD'.length;

/**
 * How many emails Omniva has sent today (a UTC day), which the mail provider's daily quota
 * limits (ADR 0023). A number only, kept in Redis: it holds no address and no content. The
 * count is a warning light, not a ledger, so a Redis outage loses a count and never fails a send.
 */
@Injectable()
export class SentEmails {
  private readonly logger = new Logger(SentEmails.name);

  constructor(
    private readonly redis: RedisClient,
    private readonly clock: Clock,
  ) {}

  async noteSent(): Promise<void> {
    try {
      await this.redis.countUp(this.keyForToday(), SECONDS_TO_LIVE);
    } catch {
      this.logger.warn('An email was not counted: Redis did not answer');
    }
  }

  /** How many emails went out today; zero when Redis does not answer. */
  async countToday(): Promise<number> {
    try {
      return Number((await this.redis.getText(this.keyForToday())) ?? 0);
    } catch {
      return 0;
    }
  }

  private keyForToday(): string {
    return KEY_PREFIX + this.clock.now().toISOString().slice(0, DAY_LENGTH);
  }
}
