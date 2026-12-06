import { randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

/** The secret in a feed's link: random, so the link cannot be guessed (spec, D4). */
export function newCalendarFeedToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** The address a calendar app subscribes to. */
export function calendarFeedUrlOf(apiPublicUrl: string, token: string): string {
  return new URL(`/v1/calendar-feed/${token}`, apiPublicUrl).toString();
}
