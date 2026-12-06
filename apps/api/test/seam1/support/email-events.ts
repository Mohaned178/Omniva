import { createHmac, randomBytes } from 'node:crypto';

/** The signing key the test environment gives the email-events webhook. */
export const TEST_EMAIL_EVENTS_SIGNING_KEY = 'test-email-events-signing-key-not-a-secret';

export interface EmailEvent {
  readonly event: 'delivered' | 'failed';
  readonly recipient: string;
  readonly severity?: 'permanent' | 'temporary';
  /** The provider's own id for the event; a fresh one unless a test reports one twice. */
  readonly id?: string;
  /** The email it is about, as the provider names it: its Message-ID. */
  readonly message?: { readonly headers: { readonly 'message-id': string } };
}

export interface SignatureOptions {
  /** When the provider signed it; now unless a test signs it long ago. */
  readonly signedAt?: Date;
  /** Signs with another key, as anyone but the provider would have to. */
  readonly key?: string;
}

/** An email event as the mail provider (Mailgun) posts it to the webhook, signed as it signs. */
export function signedEmailEvent(
  event: EmailEvent,
  { signedAt = new Date(), key = TEST_EMAIL_EVENTS_SIGNING_KEY }: SignatureOptions = {},
) {
  const timestamp = String(Math.floor(signedAt.getTime() / 1000));
  const token = randomBytes(25).toString('hex');
  const signature = createHmac('sha256', key)
    .update(timestamp + token)
    .digest('hex');
  return {
    signature: { timestamp, token, signature },
    'event-data': {
      id: randomBytes(11).toString('hex'),
      timestamp: Number(timestamp),
      ...event,
    },
  };
}
