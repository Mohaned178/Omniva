import type { InboundEmail } from '@omniva/schemas';
import { z } from 'zod';

const MESSAGE_ID_HEADER = 'message-id';

/** The headers the provider lists as JSON text: a list of name and value pairs. */
const HeadersSchema = z.array(z.tuple([z.string(), z.string()]));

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
