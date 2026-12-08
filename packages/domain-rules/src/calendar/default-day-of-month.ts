import type { CalendarDate } from '@omniva/domain-types';
import { isoDayOf } from './iso-day-of.js';

/**
 * The day the calendar's day panel opens on for a month: today when today is in it, otherwise
 * the first day with something on it, otherwise the 1st. `datesWithEntries` are ISO days
 * (`2026-12-09`) in any order; those outside the month are ignored.
 */
export function defaultDayOfMonth(
  { year, month }: { readonly year: number; readonly month: number },
  today: CalendarDate,
  datesWithEntries: readonly string[],
): CalendarDate {
  if (today.year === year && today.month === month) return today;
  const prefix = isoDayOf({ year, month, day: 1 }).slice(0, 8);
  const first = datesWithEntries.filter((iso) => iso.startsWith(prefix)).sort()[0];
  const day = first === undefined ? 1 : Number(first.slice(8));
  return { year, month, day };
}
