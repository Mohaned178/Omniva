import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../platform/clock/clock.js';
import { AppConfig } from '../platform/config/app-config.js';
import { OmnivaCookie } from './omniva-cookies.js';

/** As long as Better Auth waits for the Second factor after the password. */
const PENDING_SECONDS = 10 * 60;
const PENDING_SIGN_IN_COOKIE = new OmnivaCookie('pending_sign_in', PENDING_SECONDS);
const MS_PER_SECOND = 1000;

/**
 * Remembers, in a cookie only Omniva can make, whose password a browser has just given while
 * the Second factor is still to come. Only a Second-factor reset reads it: asking for one
 * needs the password first, so the inbox alone never starts one.
 */
@Injectable()
export class PendingSignIns {
  constructor(
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}

  /** The Set-Cookie header that remembers the user's password was given on this browser. */
  rememberCookie(userId: string): string {
    const until = String(this.clock.now().getTime() + PENDING_SECONDS * MS_PER_SECOND);
    const value = `${userId}.${until}.${this.signatureOf(userId, until)}`;
    return PENDING_SIGN_IN_COOKIE.setHeader(value, this.config);
  }

  /** The user whose password this browser gave a few minutes ago, if it did. */
  userOf(headers: Headers): string | undefined {
    const cookie = PENDING_SIGN_IN_COOKIE.valueIn(headers);
    const [userId, until, signature] = cookie?.split('.') ?? [];
    if (userId === undefined || until === undefined || signature === undefined) return undefined;
    const expected = Buffer.from(this.signatureOf(userId, until));
    const given = Buffer.from(signature);
    const isGenuine = given.length === expected.length && timingSafeEqual(given, expected);
    const isCurrent = Number(until) > this.clock.now().getTime();
    return isGenuine && isCurrent ? userId : undefined;
  }

  private signatureOf(userId: string, until: string): string {
    return createHmac('sha256', this.config.authSecret)
      .update(`pending-sign-in:${userId}:${until}`)
      .digest('base64url');
  }
}
