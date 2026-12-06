import { Injectable } from '@nestjs/common';
import type { EmailEvent } from '@omniva/schemas';
import { UserEmailAddresses } from '../identity/user-email-addresses.js';
import { Clock } from '../platform/clock/clock.js';
import { AppConfig } from '../platform/config/app-config.js';
import { isSignedByProvider } from '../platform/http/provider-signature.js';
import { DeliveryProblems } from './delivery-problems.js';
import { EmailDeliveryFailures } from './email-delivery-failures.js';
import { EmailEventNotSigned } from './errors/email-event-not-signed.js';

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
    private readonly failures: EmailDeliveryFailures,
  ) {}

  async receive({ signature, 'event-data': data }: EmailEvent): Promise<void> {
    if (!isSignedByProvider(signature, this.config.emailEventsSigningKey, this.clock.now())) {
      throw new EmailEventNotSigned('The email event is not signed by the mail provider.');
    }
    // Every failure counts towards a spike, whoever the email was to (spec, Operations).
    if (data.event === FAILED_EVENT) {
      await this.failures.note({
        messageId: data.message?.headers?.['message-id'],
        reportId: data.id ?? signature.token,
      });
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
}
