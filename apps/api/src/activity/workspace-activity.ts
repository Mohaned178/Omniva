import { Injectable } from '@nestjs/common';
import { isRoleAtLeast } from '@omniva/domain-rules';
import type { TimelineEntry, WorkspaceActivity } from '@omniva/schemas';
import { AutomaticChangeLog } from '../automation/automatic-change-log.js';
import { UNDO_MINIMUM_ROLE } from '../automation/undo-minimum-role.js';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordSummaries } from '../records/record-summaries.js';

/**
 * The workspace's Activity Timeline as a member reads it (spec K132): History's entries, each
 * pointing at its record, whose title is read as it is now. Reading records nothing (spec K135).
 */
@Injectable()
export class WorkspaceActivityView {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly timeline: ActivityTimeline,
    private readonly automaticChanges: AutomaticChangeLog,
    private readonly summaries: RecordSummaries,
  ) {}

  async latest(access: WorkspaceAccess, limit: number): Promise<WorkspaceActivity> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const changes = await this.timeline.page(transaction, access.workspaceId, limit);
      const titles = await this.summaries.titlesOf(
        transaction,
        access.workspaceId,
        changes.flatMap(({ recordId }) => recordId ?? []),
      );
      const notUndone = await this.automaticChanges.notUndoneAmong(
        transaction,
        access.workspaceId,
        changes.flatMap(({ automaticChangeId }) => automaticChangeId ?? []),
      );
      const mayUndo = isRoleAtLeast(access.role, UNDO_MINIMUM_ROLE);
      return {
        entries: changes.flatMap(({ occurredAt, recordId, ...change }): TimelineEntry[] => {
          const occurred = occurredAt.toISOString();
          // A Deletion's entry names no record, and nothing of it is left to show (ADR 0004).
          if (recordId === null) {
            return [
              { ...change, recordId, recordTitle: null, occurredAt: occurred, isUndoable: false },
            ];
          }
          const recordTitle = titles.get(recordId);
          if (recordTitle === undefined) return [];
          // Omniva's change can be undone once; the user's own undo of it cannot be.
          const isUndoable =
            mayUndo &&
            change.action !== 'undone' &&
            change.automaticChangeId !== null &&
            notUndone.has(change.automaticChangeId);
          return [{ ...change, recordId, recordTitle, occurredAt: occurred, isUndoable }];
        }),
      };
    });
  }
}
