import { dayOfIso } from '@omniva/domain-rules';
import type { DigestContent } from './digest-content.js';
import { whenInWords } from '../when-in-words.js';
import type { EmailMessage } from '../../platform/email/email-sender.js';

/** Every digest's subject starts so, which tells it from a reminder. */
export const DIGEST_SUBJECT = 'Your Omniva digest';

/** Where the digest's emails send the user: the app's pages, which need a sign-in. */
export interface DigestLinks {
  readonly record: (recordId: string) => string;
  readonly digest: string;
  readonly inbox: string;
  readonly settings: string;
}

export interface DigestEmailContent {
  readonly to: string;
  readonly content: DigestContent;
  readonly isQuietWeek: boolean;
  readonly links: DigestLinks;
  /** The same for every attempt at this digest, so a mail system can spot a repeat. */
  readonly messageId: string;
}

/**
 * The email for a digest, in plain words (spec E60–E62). It links to pages that need a
 * sign-in and changes nothing itself: a link in an email may be followed by a mail scanner, so
 * marking an entry done or snoozing it is done in the app. Emails are English only for now, as
 * the reminder email is.
 */
export function digestEmailMessage(email: DigestEmailContent): EmailMessage {
  const { to, messageId, isQuietWeek, links } = email;
  if (isQuietWeek) {
    return {
      to,
      subject: `${DIGEST_SUBJECT}: nothing needs you`,
      text: [
        'Nothing needs you this week, and Omniva is still watching.',
        `Turn this message off in your digest settings: ${links.settings}`,
      ].join('\n'),
      messageId,
    };
  }
  return { to, subject: DIGEST_SUBJECT, text: busyDigestText(email), messageId };
}

function busyDigestText({ content, links }: DigestEmailContent): string {
  const lines: string[] = ['Here is what Omniva has for you.'];
  const section = (heading: string, entries: readonly string[]) => {
    if (entries.length > 0) lines.push('', heading, ...entries);
  };
  const keyDate = (entry: DigestContent['comingUp'][number]) =>
    `- ${entry.recordTitle}: ${whenInWords({ precision: entry.precision, day: dayOfIso(entry.date) }, entry.daysUntil)}\n  Open: ${links.record(entry.recordId)}`;
  section('Coming up', content.comingUp.map(keyDate));
  section('Keep or cancel?', content.decisions.map(keyDate));
  if (content.leftOut.comingUp + content.leftOut.decisions > 0) {
    lines.push(
      '',
      `And ${String(content.leftOut.comingUp + content.leftOut.decisions)} more in Omniva.`,
    );
  }
  if (content.inboxCaptures > 0) {
    const noun = content.inboxCaptures === 1 ? 'item waits' : 'items wait';
    section('In your Inbox', [
      `- ${String(content.inboxCaptures)} ${noun} to be sorted: ${links.inbox}`,
    ]);
  }
  section(
    'Connections',
    content.connectionSuggestions.map(
      ({ recordTitle, recordId }) =>
        `- ${recordTitle} may belong with another record. Open it to connect them: ${links.record(recordId)}`,
    ),
  );
  if (content.insight !== null) lines.push('', content.insight);
  lines.push(
    '',
    `Mark an entry done or snooze it in Omniva: ${links.digest}`,
    `Change how often you hear from Omniva: ${links.settings}`,
  );
  return lines.join('\n');
}
