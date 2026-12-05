import { Injectable } from '@nestjs/common';
import type { ImportBatch, RunImportQuery } from '@omniva/schemas';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordChanges } from '../records/record-changes.js';
import { NothingToImport } from './errors/nothing-to-import.js';
import { ImportBatchLog } from './import-batch-log.js';
import { SpreadsheetChecks } from './spreadsheet-checks.js';

/**
 * A member importing a spreadsheet into a Type as one batch (spec L136): every row without a
 * problem becomes a record, the rows with one are skipped as the preview showed, and the whole
 * import is one entry on the Activity Timeline. The records and the entry are saved together
 * or not at all (ADR 0008), and sending the import again under its key changes nothing.
 */
@Injectable()
export class SpreadsheetImports {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly checks: SpreadsheetChecks,
    private readonly records: RecordChanges,
    private readonly batches: ImportBatchLog,
    private readonly timeline: ActivityTimeline,
    private readonly clock: Clock,
  ) {}

  async run(
    access: WorkspaceAccess,
    query: RunImportQuery,
    bytes: Uint8Array,
  ): Promise<ImportBatch> {
    const { rows } = await this.checks.check(access, query, bytes);
    const importable = rows.filter(({ problems }) => problems.length === 0);
    if (importable.length === 0) throw new NothingToImport('No row of the file can be imported.');
    const { workspaceId } = access;

    return this.database.$scopedTransaction(access, async (transaction) => {
      const importedAt = this.clock.now();
      const id = await this.batches.makeOnce(transaction, {
        workspaceId,
        typeKey: query.typeKey,
        idempotencyKey: query.idempotencyKey,
        recordCount: importable.length,
        skippedCount: rows.length - importable.length,
        importedAt,
      });
      if (id === undefined) return this.batchMadeUnder(transaction, access, query.idempotencyKey);

      const recordIds: string[] = [];
      for (const { request } of importable) {
        recordIds.push(await this.records.createInBatch(transaction, access, request));
      }
      await this.batches.addRecords(transaction, { id, workspaceId }, recordIds);
      await this.timeline.noteImport(transaction, {
        workspaceId,
        importBatchId: id,
        action: 'imported',
        actorUserId: access.userId,
        occurredAt: importedAt,
      });
      return this.batchMadeUnder(transaction, access, query.idempotencyKey);
    });
  }

  private async batchMadeUnder(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    idempotencyKey: string,
  ): Promise<ImportBatch> {
    const batch = await this.batches.madeUnder(transaction, access.workspaceId, idempotencyKey);
    if (batch === undefined) throw new Error('The import batch is missing after it was made');
    return batch;
  }
}
