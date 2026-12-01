import { Injectable, Logger } from '@nestjs/common';
import type { InboundEmail } from '@omniva/schemas';
import { UserEmailAddresses } from '../../identity/user-email-addresses.js';
import { Clock } from '../../platform/clock/clock.js';
import { AppConfig } from '../../platform/config/app-config.js';
import { isSignedByProvider } from '../../platform/http/provider-signature.js';
import { RateLimiter, type RateLimit } from '../../platform/rate-limits/rate-limiter.js';
import { PersonalWorkspaces } from '../../workspaces/personal-workspaces.js';
import { EmailCaptures } from './email-captures.js';
import { EmailIntakeNotSigned } from './errors/email-intake-not-signed.js';
import { EmailIntakeRateLimited } from './errors/email-intake-rate-limited.js';
import { ForwardingAddresses } from './forwarding-addresses.js';
import { ForwardingSenders } from './forwarding-senders.js';
import { addressIn, messageIdOf } from './inbound-email-fields.js';
import type { ReceivedAttachment } from '../../files/inbound-files.js';

/**
 * How much email one forwarding address may receive: far more than anyone forwards by hand, so
 * a stuck mail rule or someone who learned the address cannot flood an Inbox.
 */
export const EMAILS_PER_ADDRESS: RateLimit = {
  name: 'email-intake-address',
  limit: 30,
  windowSeconds: 3600,
};

/** What a reason for discarding an email is called in the log, which never names anyone. */
type DiscardReason = 'unknown address' | 'unverified sender' | 'no workspace';

/**
 * The mail provider's forwarded emails, from its webhook (spec F71–F74; GLOSSARY.md, Verified
 * sender). Only the provider calls it, and it proves so by its signature. An email is then
 * accepted only if it was sent to a user's forwarding address by one of their verified
 * senders; any other is discarded with the same answer as an accepted one, so the answer
 * teaches no one which addresses exist.
 */
@Injectable()
export class EmailIntake {
  private readonly logger = new Logger(EmailIntake.name);

  constructor(
    private readonly config: AppConfig,
    private readonly clock: Clock,
    private readonly limiter: RateLimiter,
    private readonly addresses: ForwardingAddresses,
    private readonly senders: ForwardingSenders,
    private readonly accounts: UserEmailAddresses,
    private readonly workspaces: PersonalWorkspaces,
    private readonly captures: EmailCaptures,
  ) {}

  async receive(email: InboundEmail, attachments: readonly ReceivedAttachment[]): Promise<void> {
    if (!isSignedByProvider(email, this.config.emailIntakeSigningKey, this.clock.now())) {
      throw new EmailIntakeNotSigned('The email is not signed by the mail provider.');
    }
    const recipient = email.recipient.trim().toLowerCase();
    if (!(await this.limiter.allows(EMAILS_PER_ADDRESS, recipient))) {
      // The provider tries again later, which is what we want of mail that is held back.
      throw new EmailIntakeRateLimited('Too much email is arriving at this address.');
    }
    const userId = await this.addresses.ownerOf(recipient);
    if (userId === undefined) {
      this.discard('unknown address');
      return;
    }
    const sender = addressIn(email.sender);
    if (sender === undefined || !(await this.isVerifiedSender(userId, sender))) {
      this.discard('unverified sender');
      return;
    }
    const membership = await this.workspaces.membershipOf(userId);
    if (membership === undefined) {
      this.discard('no workspace');
      return;
    }

    await this.captures.capture(
      { workspaceId: membership.workspaceId, userId, role: membership.role },
      {
        sender,
        subject: email.subject ?? '',
        body: email['body-plain'] ?? '',
        messageId: messageIdOf(email),
        attachments,
      },
    );
  }

  /** The address they signed up with is verified already; any other must have been confirmed. */
  private async isVerifiedSender(userId: string, sender: string): Promise<boolean> {
    const account = await this.accounts.addressOf(userId);
    if (account?.toLowerCase() === sender) return true;
    return this.senders.hasVerified(userId, sender);
  }

  private discard(reason: DiscardReason): void {
    this.logger.log(`Discarded a forwarded email: ${reason}`);
  }
}
