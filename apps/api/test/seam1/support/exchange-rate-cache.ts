import { Redis } from 'ioredis';
import { EXCHANGE_RATES_CACHE_KEY } from '../../../src/platform/rates/exchange-rates-cache-key.js';
import { testConfig } from './test-environment.js';

/** Empties the cache of exchange rates, so a test starts from rates it published itself. */
export async function forgetExchangeRates(): Promise<void> {
  const redis = new Redis(testConfig().redisUrl);
  try {
    await redis.del(EXCHANGE_RATES_CACHE_KEY);
  } finally {
    redis.disconnect();
  }
}
