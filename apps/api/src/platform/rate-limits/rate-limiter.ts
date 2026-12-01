import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { RedisClient } from '../cache/redis-client.js';
import { Clock } from '../clock/clock.js';
import { DatabaseClient } from '../database/database-client.js';
import { errorName } from '../errors/error-name.js';

const MS_PER_SECOND = 1000;
/** A counter outlives its window a little, so a clock that runs behind still finds it. */
const COUNTER_GRACE_SECONDS = 60;

/** How often one kind of thing may happen for one subject. */
export interface RateLimit {
  /** Names the kind of thing in the counter's key; never anyone's content. */
  readonly name: string;
  /** How many times it may happen in a window. */
  readonly limit: number;
  readonly windowSeconds: number;
}

/**
 * Counts how often things happen and says when it is too often (spec, D3; ADR 0020). Counts
 * live in Redis, shared by every API instance; while Redis is away they live in PostgreSQL, so
 * a limit holds either way. Windows are fixed and run from the injected clock, so tests can
 * move into the next one. A subject is hashed before it is kept, so no count names anyone.
 */
@Injectable()
export class RateLimiter {
  private readonly logger = new Logger(RateLimiter.name);

  constructor(
    private readonly redis: RedisClient,
    private readonly database: DatabaseClient,
    private readonly clock: Clock,
  ) {}

  /** Counts one more of it for the subject; true while that is still within the limit. */
  async allows(rule: RateLimit, subject: string): Promise<boolean> {
    const windowMs = rule.windowSeconds * MS_PER_SECOND;
    const windowStart = new Date(Math.floor(this.clock.now().getTime() / windowMs) * windowMs);
    const key = `rate:${rule.name}:${createHash('sha256').update(subject).digest('hex')}`;
    const hits = await this.countUp(key, windowStart, rule.windowSeconds);
    return hits <= rule.limit;
  }

  private async countUp(key: string, windowStart: Date, windowSeconds: number): Promise<number> {
    try {
      return await this.redis.countUp(
        `${key}:${String(windowStart.getTime())}`,
        windowSeconds + COUNTER_GRACE_SECONDS,
      );
    } catch (error) {
      this.logger.warn(`Redis could not count, using PostgreSQL: ${errorName(error)}`);
      return this.countUpInDatabase(key, windowStart);
    }
  }

  private async countUpInDatabase(key: string, windowStart: Date): Promise<number> {
    const [row] = await this.database.$queryRaw<{ hits: number }[]>`
      INSERT INTO rate_limit_window (key, window_start, hits)
      VALUES (${key}, ${windowStart}, 1)
      ON CONFLICT (key, window_start) DO UPDATE SET hits = rate_limit_window.hits + 1
      RETURNING hits`;
    // Earlier windows of this key can never be counted again.
    await this.database.$executeRaw`
      DELETE FROM rate_limit_window WHERE key = ${key} AND window_start < ${windowStart}`;
    if (row === undefined) throw new Error('PostgreSQL did not count');
    return row.hits;
  }
}
