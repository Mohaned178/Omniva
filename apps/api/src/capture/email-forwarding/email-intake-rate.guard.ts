import { type CanActivate, Injectable } from '@nestjs/common';
import { RateLimiter, type RateLimit } from '../../platform/rate-limits/rate-limiter.js';
import { EmailIntakeRateLimited } from './errors/email-intake-rate-limited.js';

/**
 * All the email Omniva will take in a minute, whoever it is for: the webhook is open to the
 * internet, and each request makes the server read a body before it can check a signature.
 */
export const EMAILS_IN_TOTAL: RateLimit = {
  name: 'email-intake-total',
  limit: 600,
  windowSeconds: 60,
};
const EVERYONE = 'everyone';

/** Refuses email once too much has arrived, before its body is read. */
@Injectable()
export class EmailIntakeRateGuard implements CanActivate {
  constructor(private readonly limiter: RateLimiter) {}

  async canActivate(): Promise<boolean> {
    if (!(await this.limiter.allows(EMAILS_IN_TOTAL, EVERYONE))) {
      throw new EmailIntakeRateLimited('Too much email is arriving.');
    }
    return true;
  }
}
