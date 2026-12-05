import { isQuietWeek } from '@omniva/domain-rules';
import type { Digest } from '@omniva/schemas';

/**
 * What a digest says, with its records named: the shape the app shows, apart from the digest's
 * own identity. The worker builds it for the email and for what it records; the API shows it.
 */
export type DigestContent = Pick<
  Digest,
  'comingUp' | 'decisions' | 'inboxCaptures' | 'connectionSuggestions' | 'insight' | 'leftOut'
>;

/** Whether nothing in the digest needs the user, counting what it left out to stay short. */
export function isQuietDigest(content: {
  readonly comingUp: readonly unknown[];
  readonly decisions: readonly unknown[];
  readonly inboxCaptures: number;
  readonly connectionSuggestions: readonly unknown[];
  readonly leftOut: DigestContent['leftOut'];
}): boolean {
  return isQuietWeek({
    comingUp: content.comingUp.length + content.leftOut.comingUp,
    decisions: content.decisions.length + content.leftOut.decisions,
    inboxCaptures: content.inboxCaptures,
    suggestions: content.connectionSuggestions.length,
  });
}
