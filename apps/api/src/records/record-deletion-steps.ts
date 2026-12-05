import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** The record being deleted, as far as another module needs to name it. */
export interface DeletedRecord {
  readonly workspaceId: string;
  readonly recordId: string;
}

/**
 * What another module does about a record of its own being deleted, inside the Deletion's
 * transaction and while the record is still there: Files queues the record's stored bytes for
 * removal, and Portability ends the full exports that still hold it. It is saved with the
 * Deletion or not at all.
 */
export type RecordDeletionStep = (
  transaction: DatabaseTransaction,
  record: DeletedRecord,
) => Promise<void>;

/**
 * Every module's part in a record's Deletion (GLOSSARY.md). Modules that keep something of a
 * record outside its row, or made from it, register their step at start-up, so Records core never
 * needs to know them, and they need not be imported by it (CODING_STANDARDS §2, §3); what is in
 * the database of the record alone goes with its row.
 */
@Injectable()
export class RecordDeletionSteps {
  private readonly steps: RecordDeletionStep[] = [];

  register(step: RecordDeletionStep): void {
    this.steps.push(step);
  }

  async runAllIn(transaction: DatabaseTransaction, record: DeletedRecord): Promise<void> {
    for (const step of this.steps) await step(transaction, record);
  }
}
