import { createHmac, randomBytes, randomUUID } from 'node:crypto';

/** The signing key the test environment gives the email-intake webhook. */
export const TEST_EMAIL_INTAKE_SIGNING_KEY = 'test-email-intake-signing-key-not-a-secret';

export interface InboundAttachment {
  readonly name: string;
  readonly mediaType: string;
  readonly bytes: Uint8Array;
}

export interface InboundEmail {
  /** The forwarding address it was sent to. */
  readonly to: string;
  /** The address that forwarded it: its From header, and by default who sent it to Omniva. */
  readonly from: string;
  /** Who sent it to Omniva, as the mail servers saw it, when that is not the From header. */
  readonly envelopeSender?: string;
  readonly subject?: string;
  readonly body?: string;
  /** Its own id; a fresh one unless a test delivers the same email twice. */
  readonly messageId?: string;
  readonly attachments?: readonly InboundAttachment[];
}

export interface SignatureOptions {
  /** When the provider signed it; now unless a test signs it long ago. */
  readonly signedAt?: Date;
  /** Signs with another key, as anyone but the provider would have to. */
  readonly key?: string;
}

/** What the mail provider (Mailgun) posts for one email: form fields, and any attachments. */
export interface InboundPost {
  readonly fields: Readonly<Record<string, string>>;
  readonly attachments: readonly InboundAttachment[];
}

/** An email as the mail provider posts it to a route's URL, signed as it signs. */
export function signedInboundEmail(
  email: InboundEmail,
  { signedAt = new Date(), key = TEST_EMAIL_INTAKE_SIGNING_KEY }: SignatureOptions = {},
): InboundPost {
  const timestamp = String(Math.floor(signedAt.getTime() / 1000));
  const token = randomBytes(25).toString('hex');
  const messageId = email.messageId ?? `<${randomUUID()}@mail.example.test>`;
  const attachments = email.attachments ?? [];
  const fields: Record<string, string> = {
    timestamp,
    token,
    signature: createHmac('sha256', key)
      .update(timestamp + token)
      .digest('hex'),
    recipient: email.to,
    sender: email.envelopeSender ?? email.from,
    from: email.from,
    subject: email.subject ?? '',
    'body-plain': email.body ?? '',
    'message-headers': JSON.stringify([
      ['Message-Id', messageId],
      ['Subject', email.subject ?? ''],
    ]),
  };
  if (attachments.length > 0) fields['attachment-count'] = String(attachments.length);
  return { fields, attachments };
}

/**
 * The request the provider makes: multipart when the email has attachments, a plain form when
 * it has none (Mailgun's own rule for a route that forwards to a URL).
 */
export function inboundRequestBody({ fields, attachments }: InboundPost): {
  readonly body: FormData | URLSearchParams;
} {
  if (attachments.length === 0) return { body: new URLSearchParams(fields) };
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  attachments.forEach(({ name, mediaType, bytes }, index) => {
    form.append(
      `attachment-${String(index + 1)}`,
      new Blob([Uint8Array.from(bytes)], { type: mediaType }),
      name,
    );
  });
  return { body: form };
}
