import { Injectable } from '@nestjs/common';
import { COVER_FILE_CHANGE } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { RecordChangeLog } from './record-change-log.js';
import type { CoverFileChoice } from './cover-photo-files.js';
import { TypeCatalog } from './type-catalog.js';
import { storedRecordOf } from './stored-record.js';

/**
 * Records core's interface for Files: whether a record can have a file attached, and the
 * timeline entry for attaching one, inside the caller's scoped transaction.
 */
@Injectable()
export class RecordFileAttachments {
  constructor(
    private readonly changeLog: RecordChangeLog,
    private readonly clock: Clock,
    private readonly catalog: TypeCatalog,
    private readonly productEvents: ProductEvents,
  ) {}

  /** Fails with RecordNotFound unless the workspace has this record. */
  async requireRecord(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<void> {
    await storedRecordOf(transaction, access, recordId);
  }

  /**
   * Notes on the record's timeline that the file was attached to it, as the change itself is
   * made, and, on an Identity document, the upload Omniva measures (M8): whether people trust it
   * with one.
   */
  async noteFileAttached(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { recordId, fileId }: Pick<CoverFileChoice, 'recordId' | 'fileId'>,
  ): Promise<void> {
    const { typeKey } = await storedRecordOf(transaction, access, recordId);
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId,
      action: 'file_attached',
      actorUserId: access.userId,
      occurredAt: this.clock.now(),
    });
    // Only an Identity document has a Holder (GLOSSARY.md).
    if (this.catalog.find(typeKey)?.hasHolder !== true) return;
    await this.productEvents.note(transaction, {
      name: 'identity-document-uploaded',
      userId: access.userId,
      fileId,
      once: [fileId],
    });
  }

  /**
   * Takes the file away as the record's Cover photo, if it is, once it is attached to another
   * record, and notes that on the record's timeline as the change itself is made. Its picture
   * would otherwise stay on a record that no longer holds it.
   */
  async clearCoverPhotoIf(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { recordId, fileId }: { readonly recordId: string; readonly fileId: string },
  ): Promise<void> {
    const now = this.clock.now();
    const { count } = await transaction.record.updateMany({
      where: { id: recordId, workspaceId: access.workspaceId, coverFileId: fileId },
      data: { coverFileId: null, updatedAt: now },
    });
    if (count === 0) return;
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId,
      action: 'updated',
      actorUserId: access.userId,
      occurredAt: now,
      changes: [{ field: COVER_FILE_CHANGE, before: fileId, after: null }],
    });
  }

  /**
   * The ids of the records whose files make up the record's Document pack: the record itself
   * and the Documents linked to it, in either direction (a policy of a car), and the Events that are
   * part of it (a booking of a trip).
   */
  async packRecordIds(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<readonly string[]> {
    await this.requireRecord(transaction, access, recordId);
    const linked = await transaction.record.findMany({
      where: {
        workspaceId: access.workspaceId,
        OR: [
          {
            block: 'document',
            OR: [
              { linksFrom: { some: { toRecordId: recordId } } },
              { linksTo: { some: { fromRecordId: recordId } } },
            ],
          },
          // What is part of a Plan, such as the Booking of a Trip, brings its files along.
          {
            block: 'event',
            linksFrom: { some: { toRecordId: recordId, relationship: 'part_of' } },
          },
        ],
      },
      select: { id: true },
    });
    return [recordId, ...linked.map(({ id }) => id).filter((id) => id !== recordId)];
  }
}
