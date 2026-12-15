import type { RecordView } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/**
 * What Records core asks of Automation to say, on a record's history, which of its automatic
 * changes (GLOSSARY.md) the user could undo now: not undone already, and the record still shows
 * what the change left. Automation owns its changes, so it answers; Records only asks.
 */
export abstract class UndoableAutomaticChanges {
  abstract among(
    transaction: DatabaseTransaction,
    workspaceId: string,
    record: Pick<RecordView, 'fields' | 'lifecycleState'>,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>>;
}
