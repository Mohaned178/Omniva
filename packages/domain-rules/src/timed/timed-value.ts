import type { CalendarDate } from '@omniva/domain-types';
import { daysInMonth } from '../calendar/days-in-month.js';
import { isoDayOf } from '../calendar/iso-day-of.js';
import { localClockOf } from '../calendar/local-clock.js';
import { instantAt } from './instant-at.js';

const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MILLISECONDS_PER_MINUTE = 60_000;
const MONTHS_PER_YEAR = 12;
/** Kiribati is fourteen hours ahead; no zone is further from UTC. */
const MAX_OFFSET_HOURS = 14;
const TWO_DIGITS = 2;

/**
 * `2027-03-26T18:00+01:00[Europe/Berlin]`: a local time, the offset then in force, and the
 * IANA time zone (RFC 9557). The offset pins the instant even in an hour the clocks pass twice.
 */
const TIMED = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})([+-])(\d{2}):(\d{2})\[([^\]]+)\]$/;

/** A Timed Event's local start in its own time zone (GLOSSARY.md, Timed Event). */
export interface LocalStart {
  readonly date: CalendarDate;
  /** Minutes since local midnight, 0 to 1439. */
  readonly minuteOfDay: number;
  readonly timeZone: string;
}

/** A Timed Event's start: an instant plus the time zone it keeps (CODING_STANDARDS §6). */
export interface TimedValue extends LocalStart {
  readonly instant: Date;
}

/**
 * Reads a Timed Event's start. The offset must be one the zone really has at that local time,
 * so a time the clocks skip, or an offset from another zone, is no start at all.
 */
export function parseTimedValue(text: string): TimedValue | undefined {
  const match = TIMED.exec(text);
  if (!match) return undefined;
  const [year, month, day, hour, minute, , offsetHours, offsetMinutes] = match
    .slice(1, 9)
    .map(Number);
  const sign = match[6] === '-' ? -1 : 1;
  const timeZone = match[9];
  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    hour === undefined ||
    minute === undefined ||
    offsetHours === undefined ||
    offsetMinutes === undefined ||
    timeZone === undefined ||
    !isKnownZone(timeZone)
  ) {
    return undefined;
  }
  if (month < 1 || month > MONTHS_PER_YEAR || day < 1 || day > daysInMonth(year, month)) {
    return undefined;
  }
  if (hour >= HOURS_PER_DAY || minute >= MINUTES_PER_HOUR) return undefined;
  if (offsetHours > MAX_OFFSET_HOURS || offsetMinutes >= MINUTES_PER_HOUR) return undefined;

  const date = { year, month, day };
  const minuteOfDay = hour * MINUTES_PER_HOUR + minute;
  const offset = sign * (offsetHours * MINUTES_PER_HOUR + offsetMinutes);
  const instant = new Date(
    Date.UTC(year, month - 1, day) + (minuteOfDay - offset) * MILLISECONDS_PER_MINUTE,
  );
  const clock = localClockOf(instant, timeZone);
  if (isoDayOf(clock.date) !== isoDayOf(date) || clock.minuteOfDay !== minuteOfDay) {
    return undefined;
  }
  return { date, minuteOfDay, timeZone, instant };
}

/** Writes a local start with the offset its instant has, the earlier one if the time is repeated. */
export function formatTimedValue(start: LocalStart): string {
  const instant = instantAt(start.date, start.minuteOfDay, start.timeZone);
  const clock = localClockOf(instant, start.timeZone);
  const offset =
    (Date.UTC(clock.date.year, clock.date.month - 1, clock.date.day) - instant.getTime()) /
      MILLISECONDS_PER_MINUTE +
    clock.minuteOfDay;
  return `${isoDayOf(clock.date)}T${clockText(clock.minuteOfDay)}${offsetText(offset)}[${start.timeZone}]`;
}

function clockText(minuteOfDay: number): string {
  return `${pad(Math.floor(minuteOfDay / MINUTES_PER_HOUR))}:${pad(minuteOfDay % MINUTES_PER_HOUR)}`;
}

function offsetText(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? '-' : '+';
  return `${sign}${clockText(Math.abs(offsetMinutes))}`;
}

function pad(value: number): string {
  return String(value).padStart(TWO_DIGITS, '0');
}

/**
 * Any zone the platform knows, spelt as given: ICU still calls Asia/Kolkata "Asia/Calcutta", so
 * insisting on its own spelling would refuse current names.
 */
function isKnownZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}
