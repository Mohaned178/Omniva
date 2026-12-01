import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from '../calendar/add-calendar-days.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { nextOccurrenceOnOrAfter, type Recurrence } from './occurrences.js';

interface DoneOn {
  /** The day the Task was due. */
  readonly due: CalendarDate;
  /** The day the user marks it done, in the workspace's time zone. */
  readonly today: CalendarDate;
}

/**
 * The day a recurring Task is due next once the user marks it done (GLOSSARY.md, Recurrence):
 * the first occurrence after both its due day and today, so finishing early skips nothing and
 * finishing late does not leave the Task overdue the moment it is done. Occurrences are
 * counted from the start, never from the day it was done.
 */
export function nextDueAfterDone(recurrence: Recurrence, { due, today }: DoneOn): CalendarDate {
  const doneAfter = dayNumberOf(due) >= dayNumberOf(today) ? due : today;
  return nextOccurrenceOnOrAfter(recurrence, addCalendarDays(doneAfter, 1));
}
