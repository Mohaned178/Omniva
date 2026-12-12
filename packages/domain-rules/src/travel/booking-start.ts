import { dayNumberOf, MILLISECONDS_PER_DAY } from '../calendar/day-number.js';
import { parseDateValue } from '../key-dates/parse-date-value.js';
import { parseTimedValue } from '../timed/timed-value.js';

/**
 * When a Booking starts, as far as it says: at a time in the zone it keeps (a Timed Event), on a
 * day with no time, or not at all (missing, only a month, or not a date).
 */
export type BookingStart =
  | { readonly kind: 'timed'; readonly instant: Date; readonly timeZone: string }
  | { readonly kind: 'day'; readonly day: string }
  | { readonly kind: 'unknown' };

/** Reads a Booking's `startsAt`. */
export function bookingStartOf(text: string | undefined): BookingStart {
  if (text === undefined) return { kind: 'unknown' };
  const timed = parseTimedValue(text);
  if (timed !== undefined)
    return { kind: 'timed', instant: timed.instant, timeZone: timed.timeZone };
  const value = parseDateValue(text);
  return value?.precision === 'exact' ? { kind: 'day', day: text } : { kind: 'unknown' };
}

/** Earliest first; a Booking with no start comes last. A day counts from its first moment (UTC). */
export function compareBookingStarts(a: BookingStart, b: BookingStart): number {
  const at = (start: BookingStart): number => {
    if (start.kind === 'timed') return start.instant.getTime();
    if (start.kind === 'unknown') return Number.POSITIVE_INFINITY;
    const value = parseDateValue(start.day);
    return value?.precision === 'exact'
      ? dayNumberOf(value.date) * MILLISECONDS_PER_DAY
      : Number.POSITIVE_INFINITY;
  };
  const [first, second] = [at(a), at(b)];
  if (first === second) return 0;
  return first < second ? -1 : 1;
}

/** The city a time zone is named for ("London" for `Europe/London`); a zone with no city is itself. */
export function timeZonePlaceOf(timeZone: string): string {
  const place = timeZone.split('/').at(-1) ?? timeZone;
  return place.replaceAll('_', ' ');
}
