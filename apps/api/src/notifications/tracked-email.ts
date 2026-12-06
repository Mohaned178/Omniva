import { Injectable } from '@nestjs/common';
import { EmailRefused } from '../platform/email/email-refused.js';
import { EmailSender, type EmailMessage } from '../platform/email/email-sender.js';
import { DeliveryProblems } from './delivery-problems.js';
import { EmailDeliveryFailures } from './email-delivery-failures.js';
import type { UserAddress } from './user-address.js';

/** What became of one email to a user's address. */
export type SendOutcome = 'sent' | 'refused';

/**
 * Sends Omniva's own emails to a user and tracks what becomes of them (spec D53): a refusal is
 * recorded as a delivery problem, and an email the server takes answers one. A failure that
 * might pass still rejects, for the caller to try again. Every failure is counted, so a spike
 * of them alerts the operators.
 */
@Injectable()
export class TrackedEmail {
  constructor(
    private readonly email: EmailSender,
    private readonly problems: DeliveryProblems,
    private readonly failures: EmailDeliveryFailures,
  ) {}

  async send(to: UserAddress, message: Omit<EmailMessage, 'to'>): Promise<SendOutcome> {
    try {
      await this.email.send({ ...message, to: to.address });
    } catch (error) {
      await this.failures.note({ messageId: message.messageId });
      if (!(error instanceof EmailRefused)) throw error;
      await this.problems.recordFailure(to, 'refused');
      return 'refused';
    }
    await this.problems.addressAccepted(to);
    return 'sent';
  }
}
