import type { CalendarDate } from '@omniva/domain-types';
import { addCalendarDays } from './add-calendar-days.js';
import { daysInMonth } from './days-in-month.js';
import { mondayIndexOf } from './monday-index-of.js';

const DAYS_IN_WEEK = 7;

/**
 * The weeks a month grid shows, each running Monday to Sunday (the owner chose a Monday start).
 * The first and last weeks hold days of the neighbouring months, so every week is whole; a
 * month takes only the weeks it needs, four to six.
 */
export function weeksOfMonth(year: number, month: number): readonly (readonly CalendarDate[])[] {
  const first: CalendarDate = { year, month, day: 1 };
  const length = daysInMonth(year, month);
  const leading = mondayIndexOf(first);
  const weekCount = Math.ceil((leading + length) / DAYS_IN_WEEK);
  const start = addCalendarDays(first, -leading);
  return Array.from({ length: weekCount }, (_, week) =>
    Array.from({ length: DAYS_IN_WEEK }, (_day, dayOfWeek) =>
      addCalendarDays(start, week * DAYS_IN_WEEK + dayOfWeek),
    ),
  );
}
