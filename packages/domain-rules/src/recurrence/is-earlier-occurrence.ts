import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { isOccurrenceOf, type Recurrence } from './occurrences.js';

/**
 * Whether the day is one of a recurring Key date's own days before the one it is on now: an
 * occurrence that has passed, whose reminder stays until the user handles it (spec D52).
 */
export function isEarlierOccurrence(
  recurrence: Recurrence,
  current: CalendarDate,
  day: CalendarDate,
): boolean {
  return dayNumberOf(day) < dayNumberOf(current) && isOccurrenceOf(recurrence, day);
}
