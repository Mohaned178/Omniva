import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { EmailEvent } from '@omniva/schemas';
import { UserEmailAddresses } from '../identity/user-email-addresses.js';
import { Clock } from '../platform/clock/clock.js';
import { AppConfig } from '../platform/config/app-config.js';
import { DeliveryProblems } from './delivery-problems.js';
import { EmailEventNotSigned } from './errors/email-event-not-signed.js';

/** How far a signature's time may be from now; an older one could be a replay. */
const SIGNATURE_TOLERANCE_MS = 15 * 60 * 1000;
const MS_PER_SECOND = 1000;

/**
 * What the mail provider reports about the emails Omniva sent (spec D53): a permanent failure
 * is a bounce, which the user is told about, and a delivery clears any problem with the
 * address. A temporary failure is the provider's to retry and needs nothing from the user.
 */
@Injectable()
export class EmailEvents {
  constructor(
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly addresses: UserEmailAddresses,
    private readonly problems: DeliveryProblems,
  ) {}

  async receive({ signature, 'event-data': data }: EmailEvent): Promise<void> {
    if (!this.isSignedByProvider(signature)) {
      throw new EmailEventNotSigned('The email event is not signed by the mail provider.');
    }
    const address = data.recipient;
    if (address === undefined) return;
    const userId = await this.addresses.userIdAt(address);
    // An address that belongs to no user says nothing about anyone.
    if (userId === undefined) return;
    if (data.event === 'failed' && data.severity === 'permanent') {
      await this.problems.recordFailure({ userId, address }, 'bounced');
    } else if (data.event === 'delivered') {
      await this.problems.recordSuccess({ userId, address }, 'delivered');
    }
  }

  /** Mailgun signs the timestamp and token with HMAC-SHA256 under the webhook signing key. */
  private isSignedByProvider({ timestamp, token, signature }: EmailEvent['signature']): boolean {
    const key = this.config.emailEventsSigningKey;
    if (key === undefined) return false;
    const signedAt = Number(timestamp) * MS_PER_SECOND;
    if (Math.abs(this.clock.now().getTime() - signedAt) > SIGNATURE_TOLERANCE_MS) return false;
    const expected = createHmac('sha256', key)
      .update(timestamp + token)
      .digest();
    const given = Buffer.from(signature, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }
}
