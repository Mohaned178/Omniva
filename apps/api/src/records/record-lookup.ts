import { Injectable } from '@nestjs/common';
import type { Block, RecordView } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { lockRecord } from './lock-record.js';
import { keptRecurrenceOf, type KeptRecurrence } from './recurrence/kept-recurrence.js';
import { RecordViews } from './record-views.js';
import { storedRecordOf } from './stored-record.js';

/** A record with the building block its Type is built on, which the record itself never shows. */
export interface LookedUpRecord {
  readonly record: RecordView;
  readonly block: Block;
  /** How the record repeats, counted from the day the user last gave its date; none if it does not. */
  readonly recurrence: KeptRecurrence | undefined;
}

/**
 * Records core's interface for reading one record inside the caller's scoped transaction, for
 * Life modules that check what a record is before acting on it (CODING_STANDARDS §3, interface
 * segregation). A record of another workspace is simply not found.
 */
@Injectable()
export class RecordLookup {
  constructor(private readonly views: RecordViews) {}

  /** As `inTransaction`, once any change in progress on the record has finished and held until the caller commits. */
  async lockedInTransaction(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<LookedUpRecord> {
    await lockRecord(transaction, access.workspaceId, recordId);
    return this.inTransaction(transaction, access, recordId);
  }

  async inTransaction(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<LookedUpRecord> {
    const stored = await storedRecordOf(transaction, access, recordId);
    return {
      record: await this.views.of(transaction, access.workspaceId, stored),
      block: stored.block,
      recurrence: keptRecurrenceOf(stored),
    };
  }
}
