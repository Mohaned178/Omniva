import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { nextOccurrenceOnOrAfter, type Recurrence } from '../recurrence/occurrences.js';
import type { DatedKeyDate } from '../reminders/outstanding-due-notices.js';
import { lastDayOf } from './last-day-of.js';
import type { KeyDatePassing } from './passing-of.js';

export interface PassingCheck {
  readonly passing: KeyDatePassing;
  readonly keyDate: DatedKeyDate;
  /** Required to roll a date forward or move it to its next occurrence. */
  readonly recurrence?: Recurrence;
  /** Today in the user's current time zone. */
  readonly today: CalendarDate;
}

/** What Omniva does about a Key date that has passed. */
export type PassingOutcome =
  | { readonly passing: 'auto_roll' | 'next_occurrence'; readonly to: CalendarDate }
  | { readonly passing: 'expiry' };

/**
 * What to do now about a Key date, if its last day has ended in the user's time zone: a date
 * passes the day after it, so a renewal still shows "today" on its own day and a reminder due
 * that day still comes. A rolled date lands on the first occurrence still to come, however many
 * were missed while Omniva was away, so it is never left in the past.
 */
export function outcomeOfPassing({
  passing,
  keyDate,
  recurrence,
  today,
}: PassingCheck): PassingOutcome | undefined {
  if (dayNumberOf(lastDayOf(keyDate)) >= dayNumberOf(today)) return undefined;
  if (passing === 'expiry') return { passing };
  if (recurrence === undefined) {
    throw new Error(`A ${passing} needs the recurrence to move the date by`);
  }
  return { passing, to: nextOccurrenceOnOrAfter(recurrence, today) };
}
