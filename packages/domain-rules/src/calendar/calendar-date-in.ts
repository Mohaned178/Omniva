import type { CalendarDate } from '@omniva/domain-types';
import { localClockOf } from './local-clock.js';

/**
 * The calendar day an instant falls on in a time zone: "today" for a user there. Key dates
 * have no time of their own, so they come on the day the user's current time zone counts
 * (GLOSSARY.md, Time zone).
 */
export function calendarDateIn(instant: Date, timeZone: string): CalendarDate {
  return localClockOf(instant, timeZone).date;
}
