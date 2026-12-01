import { MAX_CAPTURE_TEXT_LENGTH } from '@omniva/schemas';

const ATTACHMENTS_NOT_KEPT_NOTE = 'Not kept:';
const CUT_SHORT_NOTE = 'Cut short: the rest of this email did not fit in the Inbox.';

/**
 * What the Inbox shows of an email: its subject, then its text, cut to what a Capture holds,
 * then notes on what could not be kept (a body that was cut, attachments left out) so the user
 * knows to look in the email itself. Null when the email said nothing at all.
 */
export function captureTextOf(
  subject: string,
  body: string,
  attachmentsNotKept: readonly string[],
): string | null {
  const said = [subject.trim(), body.trim()].filter((part) => part.length > 0).join('\n\n');
  const cutNote = said.length > MAX_CAPTURE_TEXT_LENGTH ? CUT_SHORT_NOTE : '';
  const attachmentsNote =
    attachmentsNotKept.length === 0
      ? ''
      : `${ATTACHMENTS_NOT_KEPT_NOTE} ${attachmentsNotKept.join(', ')}`;
  const text = [said.slice(0, MAX_CAPTURE_TEXT_LENGTH), cutNote, attachmentsNote].filter(
    (part) => part.length > 0,
  );
  return text.length === 0 ? null : text.join('\n\n');
}
