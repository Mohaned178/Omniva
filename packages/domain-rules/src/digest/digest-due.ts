import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { localClockOf } from '../calendar/local-clock.js';
import { isQuietAt, type NotificationTimes } from '../notifications/is-quiet-at.js';

/** How often the user wants a digest (spec E59); weekly unless they choose otherwise. */
export type DigestCadence = 'weekly' | 'fortnightly' | 'monthly';

/** The local time a digest goes out on its day: early enough to plan the week with. */
export const DIGEST_SENDS_AT_MINUTE = 8 * 60;
/**
 * How late a digest may still go out, as when quiet hours held it. A digest later than that
 * is a stale one, so it is skipped and the next day's comes in its own time.
 */
export const DIGEST_GRACE_DAYS = 2;

const DAYS_PER_WEEK = 7;
/** Day number 0 is 1970-01-01, a Thursday; this makes a Monday weekday 0. */
const MONDAY_SHIFT = 3;
const FORTNIGHT_WEEKS = 2;

export interface DigestCheck {
  readonly cadence: DigestCadence;
  readonly now: Date;
  readonly times: NotificationTimes;
  /** The day the workspace began, in its own time zone: its first digest comes after it. */
  readonly createdOn: CalendarDate;
}

/**
 * The digest day whose digest should go out now, or undefined when none should. Digest days
 * are Mondays: every Monday, every other Monday, or the first Monday of the month (the
 * anchors never drift, so the same Mondays come round again). The digest goes out at the
 * send time of its day by the user's own clock, never in quiet hours; quiet hours that hold
 * it all day send it in the small hours of the day after.
 */
export function digestDue({
  cadence,
  now,
  times,
  createdOn,
}: DigestCheck): CalendarDate | undefined {
  const { date: today, minuteOfDay } = localClockOf(now, times.timeZone);
  const day = latestDigestDay(cadence, today);
  const daysLate = dayNumberOf(today) - dayNumberOf(day);
  if (daysLate > DIGEST_GRACE_DAYS) return undefined;
  if (dayNumberOf(day) <= dayNumberOf(createdOn)) return undefined;
  if (daysLate === 0 && minuteOfDay < DIGEST_SENDS_AT_MINUTE) return undefined;
  return isQuietAt(now, times) ? undefined : day;
}

/** The latest digest day on or before the day given. */
export function latestDigestDay(cadence: DigestCadence, today: CalendarDate): CalendarDate {
  switch (cadence) {
    case 'weekly':
      return latestMonday(today);
    case 'fortnightly': {
      const monday = latestMonday(today);
      return isEvenWeek(monday) ? monday : addCalendarDays(monday, -DAYS_PER_WEEK);
    }
    case 'monthly': {
      const thisMonth = firstMondayOf(today.year, today.month);
      if (dayNumberOf(thisMonth) <= dayNumberOf(today)) return thisMonth;
      const previous = today.month === 1 ? [today.year - 1, 12] : [today.year, today.month - 1];
      return firstMondayOf(previous[0] ?? today.year, previous[1] ?? today.month);
    }
    default:
      return assertNever(cadence);
  }
}

/** How far ahead a digest of this cadence looks for what is coming up. */
export function digestLookaheadDays(cadence: DigestCadence): number {
  switch (cadence) {
    case 'weekly':
      return DAYS_PER_WEEK;
    case 'fortnightly':
      return FORTNIGHT_WEEKS * DAYS_PER_WEEK;
    case 'monthly':
      return MONTHLY_LOOKAHEAD_DAYS;
    default:
      return assertNever(cadence);
  }
}

const MONTHLY_LOOKAHEAD_DAYS = 31;

function weekdayOf(day: CalendarDate): number {
  return (dayNumberOf(day) + MONDAY_SHIFT) % DAYS_PER_WEEK;
}

function latestMonday(day: CalendarDate): CalendarDate {
  return addCalendarDays(day, -weekdayOf(day));
}

function isEvenWeek(monday: CalendarDate): boolean {
  return ((dayNumberOf(monday) + MONDAY_SHIFT) / DAYS_PER_WEEK) % FORTNIGHT_WEEKS === 0;
}

function firstMondayOf(year: number, month: number): CalendarDate {
  const first = { year, month, day: 1 };
  return addCalendarDays(first, (DAYS_PER_WEEK - weekdayOf(first)) % DAYS_PER_WEEK);
}

function assertNever(value: never): never {
  throw new Error(`Unexpected digest cadence: ${String(value)}`);
}
