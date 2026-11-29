import type { CalendarDate } from '@omniva/domain-types';
import { daysInMonth } from '../calendar/days-in-month.js';
import type { DatedKeyDate } from '../reminders/outstanding-due-notices.js';

/** The last day the Key date may fall on: the day itself, or a month-only date's month end. */
export function lastDayOf({ precision, day }: DatedKeyDate): CalendarDate {
  switch (precision) {
    case 'exact':
      return day;
    case 'month':
      return { ...day, day: daysInMonth(day.year, day.month) };
    default: {
      const unknownPrecision: never = precision;
      throw new Error(`Unknown precision ${String(unknownPrecision)}`);
    }
  }
}
