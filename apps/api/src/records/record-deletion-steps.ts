import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** The record being deleted, as far as another module needs to name it. */
export interface DeletedRecord {
  readonly workspaceId: string;
  readonly recordId: string;
}

/**
 * What another module does about a record of its own being deleted, inside the Deletion's
 * transaction and while the record is still there, such as Files queueing the record's stored
 * bytes for removal. It is saved with the Deletion or not at all.
 */
export type RecordDeletionStep = (
  transaction: DatabaseTransaction,
  record: DeletedRecord,
) => Promise<void>;

/**
 * Every module's part in a record's Deletion (GLOSSARY.md). Modules that keep something of a
 * record outside the database register their step at start-up, so Records core never needs to
 * know them (CODING_STANDARDS §3); what is in the database goes with the record's row.
 */
@Injectable()
export class RecordDeletionSteps {
  private readonly steps: RecordDeletionStep[] = [];

  register(step: RecordDeletionStep): void {
    this.steps.push(step);
  }

  async takeIn(transaction: DatabaseTransaction, record: DeletedRecord): Promise<void> {
    for (const step of this.steps) await step(transaction, record);
  }
}
