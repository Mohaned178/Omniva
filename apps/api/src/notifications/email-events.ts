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

/** The provider's names for what became of an email (Mailgun's event data). */
const FAILED_EVENT = 'failed';
const DELIVERED_EVENT = 'delivered';
/** A failure the provider has given up retrying; a temporary one it still retries itself. */
const PERMANENT_FAILURE = 'permanent';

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
    if (data.recipient === undefined) return;
    const owner = await this.addresses.ownerOf(data.recipient);
    // An address that belongs to no user says nothing about anyone.
    if (owner === undefined) return;
    if (data.event === FAILED_EVENT && data.severity === PERMANENT_FAILURE) {
      await this.problems.recordFailure(owner, 'bounced');
    } else if (data.event === DELIVERED_EVENT) {
      await this.problems.emailDelivered(owner);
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
