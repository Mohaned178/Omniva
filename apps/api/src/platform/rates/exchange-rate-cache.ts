import { Injectable, Logger } from '@nestjs/common';
import type { PublishedRates } from '@omniva/domain-rules';
import { CurrencyCodeSchema } from '@omniva/schemas';
import { z } from 'zod';
import { RedisClient } from '../cache/redis-client.js';

/** Non-personal, so it carries no workspace or user (ADR 0020); versioned so its shape can change. */
const CACHE_KEY = 'exchange-rates:v1';
/**
 * Long enough to carry the weekend and a missed refresh or two, short enough that rates never
 * go stale unnoticed; the worker refreshes them every day.
 */
const SECONDS_TO_LIVE = 3 * 24 * 60 * 60;

const CachedRatesSchema = z.object({
  base: CurrencyCodeSchema,
  date: z.iso.date(),
  source: z.string(),
  rates: z.record(z.string(), z.number().positive()),
});

/**
 * The latest published exchange rates, kept in Redis for the API to convert with. Redis is
 * disposable (ADR 0020): while it is away or empty there are no rates, and amounts simply stay
 * in their own currencies. Nothing is logged of what it holds.
 */
@Injectable()
export class ExchangeRateCache {
  private readonly logger = new Logger(ExchangeRateCache.name);

  constructor(private readonly redis: RedisClient) {}

  /** Rejects while Redis is away, so the refresh job is retried. */
  async store(rates: PublishedRates): Promise<void> {
    await this.redis.setText(CACHE_KEY, JSON.stringify(rates), SECONDS_TO_LIVE);
  }

  /** The cached rates, or undefined when there are none or Redis cannot be reached. */
  async read(): Promise<PublishedRates | undefined> {
    try {
      const text = await this.redis.getText(CACHE_KEY);
      return text === undefined ? undefined : CachedRatesSchema.parse(JSON.parse(text));
    } catch {
      this.logger.warn('Exchange rates are unavailable from the cache');
      return undefined;
    }
  }
}
