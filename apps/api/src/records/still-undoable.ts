import { isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, LifecycleState, RecordFields } from '@omniva/schemas';
import { exactDayOf } from './key-dates/exact-day-of.js';

/**
 * Whether the record still shows the day an automatic roll moved a Key date to. If not, the user
 * gave it another date or a later roll moved it on, and that change comes first.
 */
export function isStillRolledTo(
  fields: RecordFields,
  fieldKey: string,
  rolledTo: CalendarDate,
): boolean {
  const day = exactDayOf(fields[fieldKey]);
  return day !== undefined && isoDayOf(day) === isoDayOf(rolledTo);
}

/** Whether the record is still expired, as Omniva's expiry left it. */
export function isStillExpired(lifecycleState: LifecycleState | null): boolean {
  return lifecycleState === 'expired';
}
