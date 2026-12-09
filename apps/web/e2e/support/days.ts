import { addCalendarDays, calendarDateOf, isoDayOf } from '@omniva/domain-rules';

/** A calendar day this many days from today (UTC), as a date input takes it: right whenever a journey runs. */
export function dayFromToday(days: number): string {
  return isoDayOf(addCalendarDays(calendarDateOf(new Date()), days));
}
