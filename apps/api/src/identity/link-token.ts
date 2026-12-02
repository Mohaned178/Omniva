import { createHash, randomBytes } from 'node:crypto';

/** 32 random bytes: far beyond guessing, and short enough for a link. */
const TOKEN_BYTES = 32;

/** A new random token for a link Omniva emails. */
export function newLinkToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** What is stored of a link's token: its hash, so a copy of the database opens no link. */
export function linkTokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
