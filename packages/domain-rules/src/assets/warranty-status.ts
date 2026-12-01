import type { CalendarDate, LifecycleState } from '@omniva/domain-types';
import { dayNumberOf } from '../calendar/day-number.js';
import { lastDayOf } from '../key-dates/last-day-of.js';
import type { DatedKeyDate } from '../reminders/outstanding-due-notices.js';

/** Whether an Item is under warranty today (GLOSSARY.md, Warranty status). */
export type WarrantyStatus =
  | { readonly status: 'under_warranty'; readonly endsOn: DatedKeyDate }
  | { readonly status: 'past_warranty'; readonly endsOn: DatedKeyDate }
  | { readonly status: 'not_recorded' }
  | { readonly status: 'ended_with_item' };

interface WarrantyCheck {
  readonly today: CalendarDate;
  /** The Key date the warranty ends on; undefined when it is missing or the Type has none. */
  readonly warrantyEndsOn: DatedKeyDate | undefined;
  readonly lifecycleState: LifecycleState | null;
}

/**
 * The warranty's standing today. A warranty ends with the Item, so a disposed Item has none
 * left to read. A month-only end counts to the last day of its month, as an expiry does.
 */
export function warrantyStatusOf({
  today,
  warrantyEndsOn,
  lifecycleState,
}: WarrantyCheck): WarrantyStatus {
  if (lifecycleState === 'disposed') return { status: 'ended_with_item' };
  if (warrantyEndsOn === undefined) return { status: 'not_recorded' };
  const isStillRunning = dayNumberOf(lastDayOf(warrantyEndsOn)) >= dayNumberOf(today);
  return { status: isStillRunning ? 'under_warranty' : 'past_warranty', endsOn: warrantyEndsOn };
}
