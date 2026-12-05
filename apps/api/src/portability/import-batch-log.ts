import { Injectable } from '@nestjs/common';
import type { ImportBatch } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** An import batch about to be made. */
export interface ImportBatchToMake {
  readonly workspaceId: string;
  readonly typeKey: string;
  readonly idempotencyKey: string;
  readonly recordCount: number;
  readonly skippedCount: number;
  readonly importedAt: Date;
}

/** What Portability keeps of each import batch: counts and ids, never what the file held. */
const BATCH_SELECT = {
  id: true,
  typeKey: true,
  recordCount: true,
  skippedCount: true,
  importedAt: true,
  undoneAt: true,
} as const;

interface StoredBatch {
  readonly id: string;
  readonly typeKey: string;
  readonly recordCount: number;
  readonly skippedCount: number;
  readonly importedAt: Date;
  readonly undoneAt: Date | null;
}

function viewOf(batch: StoredBatch): ImportBatch {
  return {
    id: batch.id,
    typeKey: batch.typeKey,
    recordCount: batch.recordCount,
    skippedCount: batch.skippedCount,
    importedAt: batch.importedAt.toISOString(),
    isUndone: batch.undoneAt !== null,
  };
}

/**
 * Portability's own record of the import batches, each under the unique key its import was
 * sent with: that key is what makes an import happen once however often it is sent (ADR 0012).
 */
@Injectable()
export class ImportBatchLog {
  /**
   * Records the batch, inside the caller's transaction, unless one was made under this key
   * already. Resolves to its id, for the records to be added under; undefined when it was made
   * before. A second import with the same key waits here for the first to finish.
   */
  async makeOnce(
    transaction: DatabaseTransaction,
    batch: ImportBatchToMake,
  ): Promise<string | undefined> {
    const [made] = await transaction.importBatch.createManyAndReturn({
      data: batch,
      skipDuplicates: true,
      select: { id: true },
    });
    return made?.id;
  }

  async addRecords(
    transaction: DatabaseTransaction,
    batch: { readonly id: string; readonly workspaceId: string },
    recordIds: readonly string[],
  ): Promise<void> {
    await transaction.importBatchRecord.createMany({
      data: recordIds.map((recordId) => ({
        importBatchId: batch.id,
        workspaceId: batch.workspaceId,
        recordId,
      })),
    });
  }

  async madeUnder(
    transaction: DatabaseTransaction,
    workspaceId: string,
    idempotencyKey: string,
  ): Promise<ImportBatch | undefined> {
    const batch = await transaction.importBatch.findFirst({
      where: { workspaceId, idempotencyKey },
      select: BATCH_SELECT,
    });
    return batch ? viewOf(batch) : undefined;
  }

  /**
   * The batch in the workspace, locked until the caller commits so two undos of it cannot both
   * go through; undefined when the workspace has none by that id.
   */
  async lock(
    transaction: DatabaseTransaction,
    workspaceId: string,
    id: string,
  ): Promise<ImportBatch | undefined> {
    await transaction.$queryRaw`
      SELECT id FROM import_batch WHERE workspace_id = ${workspaceId} AND id = ${id} FOR UPDATE`;
    const batch = await transaction.importBatch.findFirst({
      where: { workspaceId, id },
      select: BATCH_SELECT,
    });
    return batch ? viewOf(batch) : undefined;
  }

  async recordIdsOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    importBatchId: string,
  ): Promise<readonly string[]> {
    const records = await transaction.importBatchRecord.findMany({
      where: { workspaceId, importBatchId },
      select: { recordId: true },
    });
    return records.map(({ recordId }) => recordId);
  }

  async markUndone(
    transaction: DatabaseTransaction,
    id: string,
    at: Date,
  ): Promise<ImportBatch> {
    return viewOf(
      await transaction.importBatch.update({
        where: { id },
        data: { undoneAt: at },
        select: BATCH_SELECT,
      }),
    );
  }

  /** The batches among these ids, by id, for the Activity Timeline to say what each made. */
  async among(
    transaction: DatabaseTransaction,
    workspaceId: string,
    ids: readonly string[],
  ): Promise<ReadonlyMap<string, ImportBatch>> {
    const batches = await transaction.importBatch.findMany({
      where: { workspaceId, id: { in: [...ids] } },
      select: BATCH_SELECT,
    });
    return new Map(batches.map((batch) => [batch.id, viewOf(batch)]));
  }
}
