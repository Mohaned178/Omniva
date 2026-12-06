import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { parseDateValue } from '../key-dates/parse-date-value.js';

/** Where a Trip is by date (GLOSSARY.md, Trip); never stored, so it can never go stale. */
export type TripStatus = 'upcoming' | 'in_progress' | 'past' | 'undated';

/** The two fields of a Trip that say when it is, as the record holds them. */
export interface TripDates {
  readonly startsOn?: string | undefined;
  readonly endsOn?: string | undefined;
}

/** An exact day from a record's date field; a month, a missing date or no date gives none. */
export function exactDayOf(text: string | undefined): CalendarDate | undefined {
  const value = text === undefined ? undefined : parseDateValue(text);
  return value?.precision === 'exact' ? value.date : undefined;
}

/**
 * Whether the Trip is upcoming, in progress or past on `today`: in progress from its first day
 * through its last. A Trip without both days as exact dates has no status, since saying
 * "upcoming" of a trip whose end is unknown could hide that it is under way.
 */
export function tripStatusOf(today: CalendarDate, { startsOn, endsOn }: TripDates): TripStatus {
  const first = exactDayOf(startsOn);
  const last = exactDayOf(endsOn);
  if (first === undefined || last === undefined) return 'undated';
  const now = dayNumberOf(today);
  if (now < dayNumberOf(first)) return 'upcoming';
  if (now > dayNumberOf(last)) return 'past';
  return 'in_progress';
}
