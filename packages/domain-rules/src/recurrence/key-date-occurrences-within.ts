import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { occurrencesWithin, type DayWindow, type Recurrence } from './occurrences.js';

/** A Key date's day, and its recurrence when its occurrences come on their own. */
export interface OccurringKeyDate {
  readonly day: CalendarDate;
  readonly recurrence?: Recurrence;
}

/**
 * The days a Key date falls on in the window, earliest first: its own day, then its
 * recurrence's later occurrences. None comes before its own day, which for a recurring date is
 * its next occurrence.
 */
export function keyDateOccurrencesWithin(
  { day, recurrence }: OccurringKeyDate,
  window: DayWindow,
): readonly CalendarDate[] {
  const isInWindow = (candidate: CalendarDate): boolean =>
    dayNumberOf(window.from) <= dayNumberOf(candidate) &&
    dayNumberOf(candidate) < dayNumberOf(window.until);
  const own = isInWindow(day) ? [day] : [];
  if (recurrence === undefined) return own;
  const dayAfter = addCalendarDays(day, 1);
  const from = dayNumberOf(dayAfter) > dayNumberOf(window.from) ? dayAfter : window.from;
  return [...own, ...occurrencesWithin(recurrence, { from, until: window.until })];
}
