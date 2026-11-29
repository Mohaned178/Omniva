import type { CalendarDate } from '@omniva/domain-types';
import { MILLISECONDS_PER_DAY } from '../calendar/day-number.js';
import { localClockOf } from '../calendar/local-clock.js';

const MILLISECONDS_PER_MINUTE = 60_000;

/** A Timed Event's local time of day and the time zone it keeps (GLOSSARY.md, Timed Event). */
export interface TimeOfDayIn {
  /** Minutes since local midnight, 0 to 1439. */
  readonly minuteOfDay: number;
  readonly timeZone: string;
}

/**
 * The instant a local time of day on a date falls on in an IANA time zone, by its own clocks:
 * how a Timed Event's occurrence keeps its local time across daylight-saving changes (GLOSSARY.md,
 * Timed Event). As RFC 5545 has it, a time the clocks pass twice is the first of the two, and a
 * time they skip is moved on by the length of the gap (02:30 becomes 03:30).
 */
export function instantAt(date: CalendarDate, { minuteOfDay, timeZone }: TimeOfDayIn): Date {
  const asIfUtc =
    Date.UTC(date.year, date.month - 1, date.day) + minuteOfDay * MILLISECONDS_PER_MINUTE;
  // Within a day of it the zone keeps at most two offsets: the one before a change and after.
  const before = offsetAt(asIfUtc - MILLISECONDS_PER_DAY, timeZone);
  const after = offsetAt(asIfUtc + MILLISECONDS_PER_DAY, timeZone);
  // A larger offset means an earlier instant, so it is tried first.
  for (const offset of [Math.max(before, after), Math.min(before, after)]) {
    const candidate = asIfUtc - offset;
    if (shows(candidate, timeZone, asIfUtc)) return new Date(candidate);
  }
  return new Date(asIfUtc - before);
}

/** How far ahead of UTC the zone's clocks are at the instant, in milliseconds. */
function offsetAt(instant: number, timeZone: string): number {
  return localAsIfUtc(instant, timeZone) - instant;
}

function shows(instant: number, timeZone: string, asIfUtc: number): boolean {
  return localAsIfUtc(instant, timeZone) === asIfUtc;
}

/** The zone's wall clock at the instant, read as if it were a UTC time. */
function localAsIfUtc(instant: number, timeZone: string): number {
  const { date, minuteOfDay } = localClockOf(new Date(instant), timeZone);
  return Date.UTC(date.year, date.month - 1, date.day) + minuteOfDay * MILLISECONDS_PER_MINUTE;
}
