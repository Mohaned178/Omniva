import { Injectable } from '@nestjs/common';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordChangeLog } from './record-change-log.js';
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
  ) {}

  /** Fails with RecordNotFound unless the workspace has this record. */
  async requireRecord(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<void> {
    await storedRecordOf(transaction, access, recordId);
  }

  /** Notes on the record's timeline that a file was attached to it, as the change itself is made. */
  async noteFileAttached(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<void> {
    await this.requireRecord(transaction, access, recordId);
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId,
      action: 'file_attached',
      actorUserId: access.userId,
      occurredAt: this.clock.now(),
    });
  }
}
