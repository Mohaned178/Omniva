import { type CanActivate, Injectable } from '@nestjs/common';
import { RateLimiter, type RateLimit } from '../../platform/rate-limits/rate-limiter.js';
import { EmailIntakeRateLimited } from './errors/email-intake-rate-limited.js';

/**
 * All the email Omniva will take in a minute, whoever it is for: the webhook is open to the
 * internet, and each request makes the server read a body before it can check a signature.
 */
const EMAILS_IN_TOTAL: RateLimit = {
  name: 'email-intake-total',
  limit: 600,
  windowSeconds: 60,
};
const WHOLE_INTAKE = 'whole intake';

/**
 * Refuses email once too much has arrived, before a multipart body is read. A form body has
 * been read by then, within the size the API allows it (configureApi).
 */
@Injectable()
export class EmailIntakeRateGuard implements CanActivate {
  constructor(private readonly limiter: RateLimiter) {}

  async canActivate(): Promise<boolean> {
    if (!(await this.limiter.allows(EMAILS_IN_TOTAL, WHOLE_INTAKE))) {
      throw new EmailIntakeRateLimited('Too much email is arriving.');
    }
    return true;
  }
}
