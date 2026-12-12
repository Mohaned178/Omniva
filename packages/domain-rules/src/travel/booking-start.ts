import { dayNumberOf, MILLISECONDS_PER_DAY } from '../calendar/day-number.js';
import { parseDateValue } from '../key-dates/parse-date-value.js';
import { parseTimedValue } from '../timed/timed-value.js';

/**
 * When a Booking starts, as far as it says: at a time in the zone it keeps (a Timed Event), on a
 * day with no time, or not at all (missing, only a month, or not a date).
 */
export type BookingStart =
  | { readonly kind: 'timed'; readonly instant: Date; readonly timeZone: string }
  | { readonly kind: 'day'; readonly day: string; readonly firstMoment: number }
  | { readonly kind: 'unknown' };

/** Reads a Booking's `startsAt`. */
export function bookingStartOf(text: string | undefined): BookingStart {
  if (text === undefined) return { kind: 'unknown' };
  const timed = parseTimedValue(text);
  if (timed !== undefined)
    return { kind: 'timed', instant: timed.instant, timeZone: timed.timeZone };
  const value = parseDateValue(text);
  return value?.precision === 'exact'
    ? { kind: 'day', day: text, firstMoment: dayNumberOf(value.date) * MILLISECONDS_PER_DAY }
    : { kind: 'unknown' };
}

/** Earliest first; a Booking with no start comes last. A day counts from its first moment (UTC). */
export function compareBookingStarts(a: BookingStart, b: BookingStart): number {
  const [first, second] = [sortKeyOf(a), sortKeyOf(b)];
  if (first === second) return 0;
  return first < second ? -1 : 1;
}

/** Milliseconds since the epoch to sort by; a start that says nothing sorts after every other. */
function sortKeyOf(start: BookingStart): number {
  switch (start.kind) {
    case 'timed':
      return start.instant.getTime();
    case 'day':
      return start.firstMoment;
    case 'unknown':
      return Number.POSITIVE_INFINITY;
    default: {
      const unreachable: never = start;
      return unreachable;
    }
  }
}

/** The city a time zone is named for ("London" for `Europe/London`); a zone with no city is itself. */
export function timeZonePlaceOf(timeZone: string): string {
  const place = timeZone.split('/').at(-1) ?? timeZone;
  return place.replaceAll('_', ' ');
}
