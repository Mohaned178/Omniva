import { Redis } from 'ioredis';
import { testConfig } from './test-environment.js';

/** Empties the cache of exchange rates, so a test starts from rates it published itself. */
export async function forgetExchangeRates(): Promise<void> {
  const redis = new Redis(testConfig().redisUrl);
  try {
    await redis.del('exchange-rates:v1');
  } finally {
    redis.disconnect();
  }
}
