import { parseDateValue, parseTimedValue } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';

/** The exact day a Key date field holds, a Timed Event's start included; none otherwise. */
export function exactDayOf(value: string | number | undefined): CalendarDate | undefined {
  if (typeof value !== 'string') return undefined;
  const timed = parseTimedValue(value);
  if (timed !== undefined) return timed.date;
  const date = parseDateValue(value);
  return date?.precision === 'exact' ? date.date : undefined;
}
