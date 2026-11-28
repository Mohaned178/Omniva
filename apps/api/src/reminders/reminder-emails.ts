import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { isoDayOf, type DatedKeyDate } from '@omniva/domain-rules';
import { UserEmailAddresses } from '../identity/user-email-addresses.js';
import { TrackedEmail, type SendOutcome } from '../notifications/tracked-email.js';
import type { UserAddress } from '../notifications/user-address.js';
import { AppConfig } from '../platform/config/app-config.js';
import { WorkspaceMembers } from '../workspaces/workspace-members.js';
import { reminderEmailMessage } from './reminder-email-message.js';

/** The web app's page for a record, which the email links to. */
const RECORD_PAGE_PATH = '/app/records/';
const MESSAGE_ID_HASH_LENGTH = 32;

/** One urgent reminder to send: which due notice it is, and what its email says. */
export interface UrgentReminder {
  readonly recordId: string;
  readonly fieldKey: string;
  readonly daysBefore: number;
  readonly recordTitle: string;
  readonly keyDate: DatedKeyDate;
  readonly daysLeft: number;
}

/** Emails urgent reminders to the members of the workspace they belong to. */
@Injectable()
export class ReminderEmails {
  constructor(
    private readonly members: WorkspaceMembers,
    private readonly addresses: UserEmailAddresses,
    private readonly email: TrackedEmail,
    private readonly config: AppConfig,
  ) {}

  /** Where the workspace's reminders go: each member's verified address. */
  async recipientsOf(workspaceId: string): Promise<readonly UserAddress[]> {
    const recipients: UserAddress[] = [];
    for (const userId of await this.members.userIdsOf(workspaceId)) {
      const address = await this.addresses.addressOf(userId);
      if (address !== undefined) recipients.push({ userId, address });
    }
    return recipients;
  }

  /**
   * Sends the reminder to each recipient, resolving to "refused" when every one refused it for
   * good. The caller records the delivery in the same transaction, so a failure that might pass
   * rejects and leaves it to be retried. A personal workspace has one member; when shared
   * workspaces come (stage 2), each member's email needs a delivery of its own, or a failure
   * for one would resend to the others.
   */
  async send(recipients: readonly UserAddress[], reminder: UrgentReminder): Promise<SendOutcome> {
    const recordUrl = new URL(
      `${RECORD_PAGE_PATH}${encodeURIComponent(reminder.recordId)}`,
      this.config.webOrigin,
    ).toString();
    const outcomes: SendOutcome[] = [];
    for (const recipient of recipients) {
      const message = reminderEmailMessage({
        to: recipient.address,
        recordTitle: reminder.recordTitle,
        keyDate: reminder.keyDate,
        daysLeft: reminder.daysLeft,
        recordUrl,
        messageId: this.messageIdOf(reminder, recipient.address),
      });
      outcomes.push(await this.email.send(recipient, message));
    }
    return outcomes.every((outcome) => outcome === 'refused') ? 'refused' : 'sent';
  }

  /**
   * Derived from the due notice's unique key, never from content, so every attempt at it
   * carries the same Message-ID.
   */
  private messageIdOf(reminder: UrgentReminder, to: string): string {
    const key = [
      reminder.recordId,
      reminder.fieldKey,
      isoDayOf(reminder.keyDate.day),
      String(reminder.daysBefore),
      to,
    ].join(':');
    const hash = createHash('sha256').update(key).digest('hex').slice(0, MESSAGE_ID_HASH_LENGTH);
    return `<reminder.${hash}@${new URL(this.config.webOrigin).hostname}>`;
  }
}
