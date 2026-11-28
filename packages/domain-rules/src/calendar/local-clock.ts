import type { CalendarDate } from '@omniva/domain-types';

const MINUTES_PER_HOUR = 60;
/** Intl writes midnight as hour 24 in some environments; it is hour 0 of the day. */
const MIDNIGHT_AS_24 = 24;

/** What a wall clock and calendar in a time zone show at one instant. */
export interface LocalClock {
  readonly date: CalendarDate;
  /** Minutes since local midnight, 0 to 1439. */
  readonly minuteOfDay: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** One formatter per time zone: building them is slow, and they never change. */
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const known = formatters.get(timeZone);
  if (known) return known;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    calendar: 'gregory',
    numberingSystem: 'latn',
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  });
  formatters.set(timeZone, formatter);
  return formatter;
}

/**
 * The local date and time at an instant in an IANA time zone, by its own clocks, daylight
 * saving included. Throws a RangeError for a time zone the platform does not know.
 */
export function localClockOf(instant: Date, timeZone: string): LocalClock {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((candidate) => candidate.type === type)?.value);
  const hour = part('hour') % MIDNIGHT_AS_24;
  return {
    date: { year: part('year'), month: part('month'), day: part('day') },
    minuteOfDay: hour * MINUTES_PER_HOUR + part('minute'),
  };
}
