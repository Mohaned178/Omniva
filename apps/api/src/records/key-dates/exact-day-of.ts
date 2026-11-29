import { keyDateValueOf } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';

/** The exact day a Key date field holds, a Timed Event's start included; none otherwise. */
export function exactDayOf(value: string | number | undefined): CalendarDate | undefined {
  if (typeof value !== 'string') return undefined;
  const date = keyDateValueOf(value);
  return date?.precision === 'exact' ? date.date : undefined;
}
