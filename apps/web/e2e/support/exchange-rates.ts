import { createRequire } from 'node:module';
import { resolve } from 'node:path';

interface RedisClient {
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  disconnect(): void;
}

/** ioredis belongs to the API package; the journeys borrow it to seed what the worker would fetch. */
const { Redis } = createRequire(resolve(process.cwd(), '../api/package.json'))('ioredis') as {
  Redis: new (url: string) => RedisClient;
};

/** Where the API reads published rates from (ADR 0020: non-personal, disposable). */
const EXCHANGE_RATES_CACHE_KEY = 'exchange-rates:v1';
const ONE_HOUR_SECONDS = 3600;

/** Publishes rates for the API to convert with, so a journey needs no network. */
export async function publishExchangeRates(rates: {
  readonly base: string;
  readonly date: string;
  readonly source: string;
  readonly rates: Readonly<Record<string, number>>;
}): Promise<void> {
  const redis = new Redis(process.env['TEST_REDIS_URL'] ?? process.env['REDIS_URL'] ?? '');
  try {
    await redis.set(EXCHANGE_RATES_CACHE_KEY, JSON.stringify(rates), 'EX', ONE_HOUR_SECONDS);
  } finally {
    redis.disconnect();
  }
}
