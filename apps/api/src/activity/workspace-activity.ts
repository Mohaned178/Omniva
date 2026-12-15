import { Injectable } from '@nestjs/common';
import { isRoleAtLeast } from '@omniva/domain-rules';
import type { ImportBatch, TimelineEntry, WorkspaceActivity } from '@omniva/schemas';
import { AutomaticChangeLog } from '../automation/automatic-change-log.js';
import { UNDO_MINIMUM_ROLE } from '../automation/undo-minimum-role.js';
import { ActivityTimeline, type WorkspaceTimelineEntry } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ImportBatchLog } from '../portability/import-batch-log.js';
import { RecordSummaries } from '../records/record-summaries.js';
import { UntouchedRecordRemoval } from '../records/untouched-record-removal.js';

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
    private readonly importBatches: ImportBatchLog,
    private readonly removal: UntouchedRecordRemoval,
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
      const batches = await this.importBatches.among(
        transaction,
        access.workspaceId,
        changes.flatMap(({ importBatchId }) => importBatchId ?? []),
      );
      const mayUndo = isRoleAtLeast(access.role, UNDO_MINIMUM_ROLE);
      const removable = mayUndo
        ? await this.removableImports(transaction, access.workspaceId, changes, batches)
        : new Set<string>();
      return {
        entries: changes.flatMap((change): TimelineEntry[] => {
          const { recordId, importBatchId, occurredAt, ...entry } = change;
          const occurred = { ...entry, occurredAt: occurredAt.toISOString() };
          // A Deletion's entry names no record, and nothing of it is left to show (ADR 0004).
          if (change.action === 'deleted') {
            return [
              {
                ...occurred,
                recordId: null,
                recordTitle: null,
                importBatchId: null,
                importedCount: null,
                isUndoable: false,
                isUndone: false,
              },
            ];
          }
          if (recordId === null) {
            const batch = importBatchId === null ? undefined : batches.get(importBatchId);
            if (importBatchId === null || batch === undefined) return [];
            // An import can be undone once, as a whole, while the undo would be accepted.
            const isUndoable =
              change.action === 'imported' && !batch.isUndone && removable.has(importBatchId);
            return [
              {
                ...occurred,
                recordId: null,
                recordTitle: null,
                importBatchId,
                importedCount: batch.recordCount,
                isUndoable,
                isUndone: batch.isUndone,
              },
            ];
          }
          const recordTitle = titles.get(recordId);
          if (recordTitle === undefined) return [];
          return [
            {
              ...occurred,
              recordId,
              recordTitle,
              importBatchId: null,
              importedCount: null,
              isUndoable: isAutomaticChangeUndoable(change, mayUndo, notUndone),
              isUndone: false,
            },
          ];
        }),
      };
    });
  }

  /** The not-yet-undone imports among these changes whose undoing would be accepted now. */
  private async removableImports(
    transaction: DatabaseTransaction,
    workspaceId: string,
    changes: readonly WorkspaceTimelineEntry[],
    batches: ReadonlyMap<string, ImportBatch>,
  ): Promise<ReadonlySet<string>> {
    const removable = new Set<string>();
    const pending = new Set(
      changes.flatMap(({ action, importBatchId }) =>
        action === 'imported' &&
        importBatchId !== null &&
        batches.get(importBatchId)?.isUndone === false
          ? [importBatchId]
          : [],
      ),
    );
    for (const importBatchId of pending) {
      const recordIds = await this.importBatches.recordIdsOf(
        transaction,
        workspaceId,
        importBatchId,
      );
      if (await this.removal.areUntouched(transaction, workspaceId, recordIds)) {
        removable.add(importBatchId);
      }
    }
    return removable;
  }
}

/** Omniva's change can be undone once; the user's own undo of it cannot be. */
function isAutomaticChangeUndoable(
  { action, automaticChangeId }: WorkspaceTimelineEntry,
  mayUndo: boolean,
  notUndone: ReadonlySet<string>,
): boolean {
  return (
    mayUndo && action !== 'undone' && automaticChangeId !== null && notUndone.has(automaticChangeId)
  );
}
