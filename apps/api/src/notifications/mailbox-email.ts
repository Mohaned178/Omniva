import { Injectable } from '@nestjs/common';
import { EmailRefused } from '../platform/email/email-refused.js';
import { EmailSender, type EmailMessage } from '../platform/email/email-sender.js';
import { DeliveryProblems, type Mailbox } from './delivery-problems.js';

/** What became of one email to a mailbox. */
export type SendOutcome = 'sent' | 'refused';

/**
 * Sends Omniva's own emails to a user and tracks what becomes of them (spec D53): a refusal is
 * recorded as a delivery problem, and an email the server takes answers one. A failure that
 * might pass still rejects, for the caller to try again.
 */
@Injectable()
export class MailboxEmail {
  constructor(
    private readonly email: EmailSender,
    private readonly problems: DeliveryProblems,
  ) {}

  async send(mailbox: Mailbox, message: Omit<EmailMessage, 'to'>): Promise<SendOutcome> {
    try {
      await this.email.send({ ...message, to: mailbox.address });
    } catch (error) {
      if (!(error instanceof EmailRefused)) throw error;
      await this.problems.recordFailure(mailbox, 'refused');
      return 'refused';
    }
    await this.problems.recordSuccess(mailbox, 'accepted');
    return 'sent';
  }
}
