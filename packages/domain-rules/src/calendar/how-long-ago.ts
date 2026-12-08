import { calendarDateIn } from './calendar-date-in.js';
import { dayNumberOf } from './day-number.js';

const MILLISECONDS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
/** From this many days on, a change is told by its date rather than by how long ago it was. */
const DAYS_BEFORE_A_DATE = 7;

export type HowLongAgo =
  | { readonly unit: 'now' }
  | { readonly unit: 'minute' | 'hour' | 'day'; readonly amount: number }
  | { readonly unit: 'date' };

/**
 * How to say when something happened, for the Overview's "What changed": minutes and hours
 * while it is recent, whole days counted on the calendar of the time zone ("yesterday" is the
 * day before today there, not 24 hours back), and a date after a week.
 */
export function howLongAgo(then: Date, now: Date, timeZone: string): HowLongAgo {
  const minutes = Math.floor(Math.max(0, now.getTime() - then.getTime()) / MILLISECONDS_PER_MINUTE);
  if (minutes < 1) return { unit: 'now' };
  if (minutes < MINUTES_PER_HOUR) return { unit: 'minute', amount: minutes };
  const days =
    dayNumberOf(calendarDateIn(now, timeZone)) - dayNumberOf(calendarDateIn(then, timeZone));
  if (days === 0) return { unit: 'hour', amount: Math.floor(minutes / MINUTES_PER_HOUR) };
  if (days < DAYS_BEFORE_A_DATE) return { unit: 'day', amount: days };
  return { unit: 'date' };
}
