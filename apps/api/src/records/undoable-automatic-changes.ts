import { Injectable } from '@nestjs/common';
import { calendarDateOf } from '@omniva/domain-rules';
import type { RecordView } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { isStillExpired, isStillRolledTo } from './still-undoable.js';

/**
 * Which of a record's automatic changes (GLOSSARY.md) the user could undo now, by the rules
 * undoing applies: it is not undone already, and the record still shows what it left (the
 * date it rolled to, or the state Expired). Offering Undo only then means no control that
 * answers 409.
 */
@Injectable()
export class UndoableAutomaticChanges {
  async among(
    transaction: DatabaseTransaction,
    workspaceId: string,
    record: Pick<RecordView, 'fields' | 'lifecycleState'>,
    ids: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (ids.length === 0) return new Set();
    const changes = await transaction.automaticChange.findMany({
      where: { workspaceId, id: { in: [...ids] }, undoneAt: null },
      select: { id: true, kind: true, fieldKey: true, rolledTo: true },
    });
    return new Set(
      changes
        .filter(({ kind, fieldKey, rolledTo }) =>
          kind === 'auto_roll'
            ? rolledTo !== null &&
              isStillRolledTo(record.fields, fieldKey, calendarDateOf(rolledTo))
            : isStillExpired(record.lifecycleState),
        )
        .map(({ id }) => id),
    );
  }
}
