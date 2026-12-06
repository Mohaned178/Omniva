/** A digest offers at most this many connection suggestions (spec E60). */
export const MAX_CONNECTION_SUGGESTIONS = 2;
/** A section longer than this is a list to work through, not a calm message; the rest is counted. */
export const MAX_ENTRIES_PER_SECTION = 8;

/** How much each section of a digest has to say. */
export interface DigestSections {
  readonly comingUp: number;
  readonly decisions: number;
  readonly inboxCaptures: number;
  readonly suggestions: number;
}

/**
 * Whether nothing needs the user (spec E62). The insight does not count: it is an
 * observation to read, so it never makes a week busy.
 */
export function isQuietWeek({
  comingUp,
  decisions,
  inboxCaptures,
  suggestions,
}: DigestSections): boolean {
  return comingUp + decisions + inboxCaptures + suggestions === 0;
}
