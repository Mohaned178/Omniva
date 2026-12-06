import type { DaysOnEarth } from '@omniva/domain-rules';
import { dateColumnOf } from '../platform/database/date-column.js';
import type { ScopedDatabase } from '../platform/database/scoped-database.js';

/**
 * The only look across workspaces the reminder checks make: which have notices due on any day
 * it is somewhere now, by id alone (ADR 0021). Each workspace's own time zone then narrows it to
 * its own day.
 */
export async function workspacesWithDueNotices(
  database: ScopedDatabase,
  { earliest, latest }: DaysOnEarth,
): Promise<readonly string[]> {
  const rows = await database.$scopedTransaction({ task: 'reminders.find-due' }, (tx) =>
    tx.reminderNotice.findMany({
      where: {
        remindOn: { lte: dateColumnOf(latest) },
        lapsesOn: { gte: dateColumnOf(earliest) },
      },
      distinct: ['workspaceId'],
      select: { workspaceId: true },
    }),
  );
  return rows.map(({ workspaceId }) => workspaceId);
}
