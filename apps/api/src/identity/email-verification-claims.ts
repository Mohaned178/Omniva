import { z } from 'zod';

const ClaimsSchema = z.object({
  /** The address the link was sent for: the user's address, or the old one in a change. */
  email: z.string(),
  /** Set only when the link confirms a new address. */
  updateTo: z.string().optional(),
  /** The account a change of address belongs to. */
  userId: z.string().optional(),
});

/** What an email-verification token says, read before or after Better Auth has checked it. */
export interface EmailVerificationClaims {
  readonly email: string;
  /** The link confirms a change to a new address rather than a new account. */
  readonly isEmailChange: boolean;
  /** The account whose address changes; set only for a change. */
  readonly userId: string | undefined;
}

/**
 * Reads the claims of a token Better Auth issued for an email link (a JWT) without checking
 * its signature: only Better Auth's own check decides whether a token is genuine, and these
 * claims only say which email to send or what a verified token did.
 */
export function emailVerificationClaims(token: string): EmailVerificationClaims {
  const [, payload = ''] = token.split('.');
  const parsed = ClaimsSchema.safeParse(safeJson(Buffer.from(payload, 'base64url').toString()));
  if (!parsed.success) return { email: '', isEmailChange: false, userId: undefined };
  const { email, updateTo, userId } = parsed.data;
  return { email, isEmailChange: updateTo !== undefined, userId };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
