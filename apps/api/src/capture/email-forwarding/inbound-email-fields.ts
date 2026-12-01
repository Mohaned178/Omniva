import { MAX_CAPTURE_TEXT_LENGTH, type InboundEmail } from '@omniva/schemas';
import { z } from 'zod';

const ADDRESS_IN_ANGLE_BRACKETS = /<([^<>]+)>/;
const MESSAGE_ID_HEADER = 'message-id';
const NOTHING_KEPT_NOTE = 'Not kept:';

/** The headers the provider lists as JSON text: a list of name and value pairs. */
const HeadersSchema = z.array(z.tuple([z.string(), z.string()]));

/**
 * The address in a sender as mail servers write one: either the bare address or a name with
 * the address in angle brackets. Lower case, since mailboxes ignore case; undefined when
 * there is no address in it.
 */
export function addressIn(sender: string): string | undefined {
  const candidate = (ADDRESS_IN_ANGLE_BRACKETS.exec(sender)?.[1] ?? sender).trim().toLowerCase();
  const parts = candidate.split('@');
  return parts.length === 2 && parts.every((part) => part.length > 0) ? candidate : undefined;
}

/**
 * The email's own id, which stays the same however many times the provider delivers it. The
 * provider lists it among the headers; undefined when it carries none.
 */
export function messageIdOf(email: InboundEmail): string | undefined {
  const given = email['Message-Id']?.trim();
  if (given) return given;
  if (email['message-headers'] === undefined) return undefined;
  const parsed = parseHeaders(email['message-headers']);
  const found = parsed?.find(([name]) => name.toLowerCase() === MESSAGE_ID_HEADER);
  return found?.[1].trim() || undefined;
}

function parseHeaders(json: string): z.infer<typeof HeadersSchema> | undefined {
  try {
    const parsed = HeadersSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What the Inbox shows of an email: its subject, then its text, cut to what a Capture holds,
 * then which attachments could not be kept so the user knows to look for them. Null when the
 * email said nothing at all.
 */
export function captureTextOf(
  subject: string,
  body: string,
  attachmentsNotKept: readonly string[],
): string | null {
  const said = [subject.trim(), body.trim()].filter((part) => part.length > 0).join('\n\n');
  const note =
    attachmentsNotKept.length === 0 ? '' : `${NOTHING_KEPT_NOTE} ${attachmentsNotKept.join(', ')}`;
  const text = [said.slice(0, MAX_CAPTURE_TEXT_LENGTH), note].filter((p) => p.length > 0);
  return text.length === 0 ? null : text.join('\n\n');
}
