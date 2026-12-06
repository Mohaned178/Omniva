import type { CalendarDate } from '@omniva/schemas';
import { dateColumnOf } from '../platform/database/date-column.js';

/** Where due notices are due today and have not lapsed. */
export function dueOn(today: CalendarDate) {
  const day = dateColumnOf(today);
  return { remindOn: { lte: day }, lapsesOn: { gte: day } };
}
