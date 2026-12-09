import type { CalendarDate } from '@omniva/domain-types';
import { dayOfIso } from './day-of-iso.js';
import { dayNumberOf } from './day-number.js';

const DAYS_PER_WEEK = 7;

/**
 * How many of the given days fall in each of the next `weeks` weeks, where a week is a rolling
 * block of seven days that starts today (the Overview's 12-week strip on each area card). Days
 * are `YYYY-MM-DD`; those before today or past the last week are left out.
 */
export function datedWeeksAhead(
  today: CalendarDate,
  isoDays: readonly string[],
  weeks: number,
): readonly number[] {
  const counts = Array.from({ length: weeks }, () => 0);
  const start = dayNumberOf(today);
  for (const iso of isoDays) {
    const offset = dayNumberOf(dayOfIso(iso)) - start;
    const week = Math.floor(offset / DAYS_PER_WEEK);
    if (offset >= 0 && week < weeks) counts[week] = (counts[week] ?? 0) + 1;
  }
  return counts;
}
