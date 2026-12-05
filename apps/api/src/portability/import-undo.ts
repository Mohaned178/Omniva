import { Injectable } from '@nestjs/common';
import type { ImportBatch } from '@omniva/schemas';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { UntouchedRecordRemoval } from '../records/untouched-record-removal.js';
import { ImportBatchNotFound } from './errors/import-batch-not-found.js';
import { ImportBatchUndone } from './errors/import-batch-undone.js';
import { ImportBatchLog } from './import-batch-log.js';

/**
 * A member undoing an import as a whole (spec L136): the records it made are taken away, and the
 * undoing is noted on the Activity Timeline. It is refused, changing nothing, if any of those
 * records has been changed, linked or given a file since: undoing never loses later work.
 */
@Injectable()
export class ImportUndo {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly batches: ImportBatchLog,
    private readonly removal: UntouchedRecordRemoval,
    private readonly timeline: ActivityTimeline,
    private readonly clock: Clock,
  ) {}

  async undo(access: WorkspaceAccess, importBatchId: string): Promise<ImportBatch> {
    const { workspaceId } = access;
    return this.database.$scopedTransaction(access, async (transaction) => {
      const batch = await this.batches.lock(transaction, workspaceId, importBatchId);
      if (batch === undefined) throw new ImportBatchNotFound('No such import.');
      if (batch.isUndone) throw new ImportBatchUndone('The import was undone already.');
      const recordIds = await this.batches.recordIdsOf(transaction, workspaceId, batch.id);
      await this.removal.remove(transaction, access, recordIds);
      const undoneAt = this.clock.now();
      await this.timeline.noteImport(transaction, {
        workspaceId,
        importBatchId: batch.id,
        action: 'import_undone',
        actorUserId: access.userId,
        occurredAt: undoneAt,
      });
      return this.batches.markUndone(transaction, batch.id, undoneAt);
    });
  }
}
