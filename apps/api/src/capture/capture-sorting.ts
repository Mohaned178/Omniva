import { Injectable } from '@nestjs/common';
import type { CreateRecordRequest, RecordView, Relationship } from '@omniva/schemas';
import { CaptureFiles } from '../files/capture-files.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { CaptureRecords } from '../records/capture-records.js';
import { CaptureAlreadySorted } from './errors/capture-already-sorted.js';
import { CaptureNotFound } from './errors/capture-not-found.js';

/** What a hint at capture becomes when the user sorts: the new record relates to the likely one. */
const HINTED_RECORD_RELATIONSHIP: Relationship = 'related_to';
/** ...unless the likely record is a Plan, which what is sorted into it is part of (spec H7 118). */
const HINTED_PLAN_RELATIONSHIP: Relationship = 'part_of';

/** A member sorting a Capture into a record of a Type they choose. */
@Injectable()
export class CaptureSorting {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly records: CaptureRecords,
    private readonly files: CaptureFiles,
    private readonly clock: Clock,
  ) {}

  /**
   * Makes the record, moves the Capture's files onto it and links it to the record the user
   * said it likely belongs with, all in one transaction: either the Capture has become a
   * record or it is still in the Inbox. The Capture is marked sorted first, so a second sort
   * waits for the first and is then refused rather than making a second record.
   */
  async sort(
    access: WorkspaceAccess,
    captureId: string,
    request: CreateRecordRequest,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const claimed = await transaction.capture.updateMany({
        where: { id: captureId, workspaceId: access.workspaceId, sortedAt: null },
        data: { sortedAt: this.clock.now() },
      });
      if (claimed.count === 0) await this.refuse(transaction, access, captureId);
      // A sorted Capture is no longer in the Inbox to match or to duplicate.
      await transaction.captureSuggestion.deleteMany({
        where: { OR: [{ captureId }, { otherCaptureId: captureId }] },
      });
      const record = await this.records.create(transaction, access, request);
      const { hintRecordId } = await transaction.capture.update({
        where: { id: captureId },
        data: { sortedRecordId: record.id },
        select: { hintRecordId: true },
      });
      await this.files.attachToRecord(transaction, access, captureId, record.id);
      if (hintRecordId !== null) {
        await this.records.link(transaction, access, {
          fromRecordId: record.id,
          toRecordId: hintRecordId,
          relationship: (await this.records.isPlan(transaction, access.workspaceId, hintRecordId))
            ? HINTED_PLAN_RELATIONSHIP
            : HINTED_RECORD_RELATIONSHIP,
        });
      }
      return record;
    });
  }

  private async refuse(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    captureId: string,
  ): Promise<never> {
    const existing = await transaction.capture.findFirst({
      where: { id: captureId, workspaceId: access.workspaceId },
      select: { id: true },
    });
    if (!existing) throw new CaptureNotFound('No such capture.');
    throw new CaptureAlreadySorted('This capture has already been sorted.');
  }
}
