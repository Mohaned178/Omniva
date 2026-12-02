import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { RedisClient } from '../platform/cache/redis-client.js';
import { AppConfig } from '../platform/config/app-config.js';
import { errorName } from '../platform/errors/error-name.js';

/**
 * A lookup is reused for at most a minute. A session that runs out on its own may be
 * recognised for that minute longer; a sign-out never is (forgetSessionsOf).
 */
const SESSION_LOOKUP_SECONDS = 60;
/** A sign-out's mark outlives every lookup kept before it. */
const SIGN_OUT_MARK_SECONDS = 2 * SESSION_LOOKUP_SECONDS;
/** Every key expires (ADR 0020); the sequence is used far more often than this. */
const SEQUENCE_SECONDS = 24 * 60 * 60;
const SEQUENCE_KEY = 'session-lookup:sequence';

/** Better Auth's session cookie, with the prefix it gets on https (Secure). */
const SESSION_COOKIE = /(?:^|;\s*)(?:__Secure-)?omniva\.session_token=([^;]+)/;

const CachedLookupSchema = z.object({
  userId: z.string(),
  email: z.string(),
  sessionId: z.string(),
  /** Where the lookup stood in the sequence when PostgreSQL was asked. */
  asked: z.number(),
});

/** Who a session cookie belongs to, as PostgreSQL confirmed it. */
export interface SessionOwner {
  readonly userId: string;
  readonly email: string;
  readonly sessionId: string;
}

/**
 * Redis as the secondary store for session lookups (spec, D3; ADR 0020): PostgreSQL stays
 * the source of truth, and a lookup it confirmed is reused for up to a minute. Keys are a
 * keyed hash of the cookie, so Redis never holds a session token.
 *
 * Lookups and sign-outs take their turn from one sequence in Redis. A lookup takes its turn
 * before asking PostgreSQL, and a sign-out takes its turn after PostgreSQL has it, so a kept
 * lookup that came before a sign-out of its user is always seen to be stale. Redis is
 * disposable: while it is away, every lookup goes to PostgreSQL.
 */
@Injectable()
export class SessionLookupCache {
  private readonly logger = new Logger(SessionLookupCache.name);

  constructor(
    private readonly redis: RedisClient,
    private readonly config: AppConfig,
  ) {}

  /** The kept lookup for the request's session cookie, or PostgreSQL's answer, then kept. */
  async lookUp(
    headers: Headers,
    fromDatabase: () => Promise<SessionOwner | undefined>,
  ): Promise<SessionOwner | undefined> {
    const key = this.keyFor(headers);
    if (key === undefined) return fromDatabase();
    const kept = await this.attempt('read', () => this.find(key));
    if (kept !== undefined) return kept;

    const asked = await this.attempt('numbered', () => this.nextInSequence());
    const owner = await fromDatabase();
    if (owner !== undefined && asked !== undefined) {
      const entry = JSON.stringify({ ...owner, asked });
      await this.attempt('kept', () => this.redis.setText(key, entry, SESSION_LOOKUP_SECONDS));
    }
    return owner;
  }

  /**
   * Makes every kept lookup of the user's sessions stale, after a sign-out or a change to who
   * they are. Called once PostgreSQL has the change.
   */
  async forgetSessionsOf(userId: string): Promise<void> {
    await this.attempt('forgotten', async () => {
      const turn = await this.nextInSequence();
      await this.redis.setText(signOutKey(userId), String(turn), SIGN_OUT_MARK_SECONDS);
    });
  }

  private async find(key: string): Promise<SessionOwner | undefined> {
    const text = await this.redis.getText(key);
    if (text === undefined) return undefined;
    const { asked, ...owner } = CachedLookupSchema.parse(JSON.parse(text));
    const signedOutAt = Number((await this.redis.getText(signOutKey(owner.userId))) ?? 0);
    return asked > signedOutAt ? owner : undefined;
  }

  private nextInSequence(): Promise<number> {
    return this.redis.countUp(SEQUENCE_KEY, SEQUENCE_SECONDS);
  }

  private keyFor(headers: Headers): string | undefined {
    const cookie = SESSION_COOKIE.exec(headers.get('cookie') ?? '')?.[1];
    if (cookie === undefined) return undefined;
    const digest = createHmac('sha256', this.config.authSecret).update(cookie).digest('hex');
    return `session-lookup:${digest}`;
  }

  /** Redis is disposable (ADR 0020): a failure costs speed, never a request. */
  private async attempt<T>(what: string, use: () => Promise<T>): Promise<T | undefined> {
    try {
      return await use();
    } catch (error) {
      this.logger.warn(`Session lookup not ${what} in Redis: ${errorName(error)}`);
      return undefined;
    }
  }
}

function signOutKey(userId: string): string {
  return `session-lookup:signed-out:${userId}`;
}
