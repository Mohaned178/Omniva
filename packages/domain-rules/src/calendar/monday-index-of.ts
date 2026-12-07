import type { CalendarDate } from '@omniva/domain-types';
import { dayNumberOf } from './day-number.js';

const DAYS_IN_WEEK = 7;
/** Day 0 of the continuous day count, 1 January 1970, was a Thursday: three days after Monday. */
const THURSDAY_INDEX = 3;

/** Where a day falls in a week that starts on Monday: Monday is 0 and Sunday is 6. */
export function mondayIndexOf(date: CalendarDate): number {
  return (((dayNumberOf(date) + THURSDAY_INDEX) % DAYS_IN_WEEK) + DAYS_IN_WEEK) % DAYS_IN_WEEK;
}
