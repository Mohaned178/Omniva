import { calendarDateIn } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { storedNotificationTimesIn } from '../workspaces/stored-notification-times.js';

/** Days are counted in UTC until the user chooses a time zone, as for Omniva's own work. */
const TIME_ZONE_UNTIL_CHOSEN = 'UTC';

/** Today in the workspace's own time zone, read inside the caller's transaction. */
export async function workspaceTodayIn(
  transaction: DatabaseTransaction,
  workspaceId: string,
  now: Date,
): Promise<CalendarDate> {
  const { timeZone } = await storedNotificationTimesIn(transaction, workspaceId);
  return calendarDateIn(now, timeZone ?? TIME_ZONE_UNTIL_CHOSEN);
}
