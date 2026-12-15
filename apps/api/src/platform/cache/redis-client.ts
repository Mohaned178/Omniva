import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfig } from '../config/app-config.js';

const CONNECT_TIMEOUT_MS = 1000;
const PING_TIMEOUT_MS = 1000;

/**
 * Redis (Valkey) for rate limits, session lookups and non-personal cache only (ADR 0020).
 * Redis is disposable: a failed connection is logged and retried, never fatal, and commands
 * fail fast instead of queueing while it is away.
 */
@Injectable()
export class RedisClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisClient.name);
  private readonly connection: Redis;

  constructor(config: AppConfig) {
    this.connection = new Redis(config.redisUrl, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: CONNECT_TIMEOUT_MS,
    });
    this.connection.on('error', (error: Error) => {
      this.logger.warn(`Redis unavailable: ${error.message}`);
    });
  }

  onModuleInit(): void {
    this.connection.connect().catch(() => {
      // Reported through the 'error' event; ioredis keeps retrying in the background.
    });
  }

  onModuleDestroy(): void {
    this.connection.disconnect();
  }

  /** The text kept under the key, or undefined when there is none; rejects while Redis is away. */
  async getText(key: string): Promise<string | undefined> {
    return (await this.connection.get(key)) ?? undefined;
  }

  /**
   * Keeps text under the key for `secondsToLive` seconds. Every key expires (ADR 0020), so
   * there is no way to keep one for good.
   */
  async setText(key: string, text: string, secondsToLive: number): Promise<void> {
    await this.connection.set(key, text, 'EX', secondsToLive);
  }

  /** Forgets the key; rejects while Redis is away. */
  async delete(key: string): Promise<void> {
    await this.connection.del(key);
  }

  /**
   * Counts one more under the key and says how many there now are, atomically, so two API
   * instances never both see the same count. The key expires `secondsToLive` seconds after
   * its last count (ADR 0020).
   */
  async countUp(key: string, secondsToLive: number): Promise<number> {
    const results = await this.connection.multi().incr(key).expire(key, secondsToLive).exec();
    const count = results?.[0]?.[1];
    if (typeof count !== 'number') throw new Error('Redis did not count');
    return count;
  }

  /** Resolves when Redis answers within a second; rejects otherwise. */
  async ping(): Promise<void> {
    await Promise.race([this.connection.ping(), rejectAfter(PING_TIMEOUT_MS)]);
  }
}

function rejectAfter(milliseconds: number): Promise<never> {
  return new Promise((_resolve, reject) => {
    setTimeout(() => {
      reject(new Error(`timed out after ${String(milliseconds)} ms`));
    }, milliseconds).unref();
  });
}
