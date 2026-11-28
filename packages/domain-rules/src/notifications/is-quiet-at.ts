import { localClockOf } from '../calendar/local-clock.js';

/**
 * The hours of each night when Omniva notifies no one (GLOSSARY.md, Quiet hours), as minutes
 * after local midnight: quiet from `startsAt` up to, not including, `endsAt`. A start later
 * than the end spans midnight.
 */
export interface QuietHours {
  readonly startsAt: number;
  readonly endsAt: number;
}

/** When a user may be notified: their current time zone, and their quiet hours if they keep any. */
export interface NotificationTimes {
  readonly timeZone: string;
  readonly quietHours?: QuietHours | undefined;
}

/**
 * Whether the instant falls in the user's quiet hours by the clocks of their current time
 * zone. Local clocks decide, so a night when daylight saving starts or ends is as long or as
 * short as the clocks make it.
 */
export function isQuietAt(instant: Date, { timeZone, quietHours }: NotificationTimes): boolean {
  if (quietHours === undefined) return false;
  const { minuteOfDay } = localClockOf(instant, timeZone);
  const { startsAt, endsAt } = quietHours;
  if (startsAt <= endsAt) return startsAt <= minuteOfDay && minuteOfDay < endsAt;
  return minuteOfDay >= startsAt || minuteOfDay < endsAt;
}
