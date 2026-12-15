import type { DatedKeyDate } from '@omniva/domain-rules';
import { keyDatePhrase } from './key-date-phrase.js';
import { whenInWords } from '../notifications/when-in-words.js';
import type { EmailMessage } from '../platform/email/email-sender.js';

/** An urgent reminder, as its email tells it. */
export interface ReminderEmailContent {
  readonly to: string;
  readonly recordTitle: string;
  /** Which date of the record it is, so the email can say what happens on it. */
  readonly fieldKey: string;
  readonly keyDate: DatedKeyDate;
  /** Whole days from today to the date; a month-only date counts from its first day. */
  readonly daysLeft: number;
  /** The record's page in the web app. */
  readonly recordUrl: string;
  /** The same for every attempt at this reminder, so a mail system can spot a repeat. */
  readonly messageId: string;
}

/**
 * The email for an urgent reminder, in plain words (spec D46). Emails are English only for now,
 * as the verification email is; the web app's translations come to them with Arabic.
 */
export function reminderEmailMessage(content: ReminderEmailContent): EmailMessage {
  return {
    to: content.to,
    subject: `Reminder: ${content.recordTitle}`,
    text: [
      `${content.recordTitle}: ${keyDatePhrase(content.fieldKey)} ${whenInWords(content.keyDate, content.daysLeft)}.`,
      '',
      `See it in Omniva: ${content.recordUrl}`,
      '',
      'It stays on your list of what needs your attention until you mark it handled.',
    ].join('\n'),
    messageId: content.messageId,
  };
}
