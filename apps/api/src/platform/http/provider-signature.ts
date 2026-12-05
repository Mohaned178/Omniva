import { createHmac, timingSafeEqual } from 'node:crypto';

/** How far a signature's time may be from now; an older one could be a replay. */
const SIGNATURE_TOLERANCE_MS = 15 * 60 * 1000;
const MS_PER_SECOND = 1000;

/** The three values Mailgun adds to everything it posts to a webhook. */
export interface ProviderSignature {
  readonly timestamp: string;
  readonly token: string;
  /** Hex digest. */
  readonly signature: string;
}

/**
 * Whether the provider signed this request: Mailgun signs the timestamp and token with
 * HMAC-SHA256 under the webhook signing key. With no key set, nothing is signed by anyone.
 */
export function isSignedByProvider(
  { timestamp, token, signature }: ProviderSignature,
  key: string | undefined,
  now: Date,
): boolean {
  if (key === undefined) return false;
  const signedAt = Number(timestamp) * MS_PER_SECOND;
  if (Math.abs(now.getTime() - signedAt) > SIGNATURE_TOLERANCE_MS) return false;
  const expected = createHmac('sha256', key)
    .update(timestamp + token)
    .digest();
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
