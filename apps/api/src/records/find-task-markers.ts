import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** The Key date a Task is made to find: which record, and which of its dates. */
export interface FoundKeyDate {
  readonly recordId: string;
  readonly fieldKey: string;
}

/** The key under which `openTasksFinding` names a Key date. */
export function foundKeyDateKey({ recordId, fieldKey }: FoundKeyDate): string {
  return `${recordId}:${fieldKey}`;
}

/**
 * Records core's memory of which Task finds which missing Key date (spec story 44). The Task
 * itself carries it, so it goes with the Task and needs no table of its own; a record deleted
 * from under it takes the pointer away and leaves the Task.
 */
@Injectable()
export class FindTaskMarkers {
  /** Notes that this Task finds the Key date, inside the caller's transaction. */
  async mark(
    transaction: DatabaseTransaction,
    taskId: string,
    { recordId, fieldKey }: FoundKeyDate,
  ): Promise<void> {
    await transaction.record.update({
      where: { id: taskId },
      data: { findsRecordId: recordId, findsFieldKey: fieldKey },
      select: { id: true },
    });
  }

  /** The id of the open Task finding this Key date, if there is one. */
  async openTaskFinding(
    transaction: DatabaseTransaction,
    workspaceId: string,
    { recordId, fieldKey }: FoundKeyDate,
  ): Promise<string | undefined> {
    const task = await transaction.record.findFirst({
      where: {
        workspaceId,
        findsRecordId: recordId,
        findsFieldKey: fieldKey,
        lifecycleState: 'open',
        isArchived: false,
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return task?.id;
  }

  /** The open Tasks finding the Key dates of these records, by `foundKeyDateKey`. */
  async openTasksFinding(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    if (recordIds.length === 0) return new Map();
    const tasks = await transaction.record.findMany({
      where: {
        workspaceId,
        findsRecordId: { in: [...recordIds] },
        lifecycleState: 'open',
        isArchived: false,
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, findsRecordId: true, findsFieldKey: true },
    });
    // The oldest comes last in the order above, so it is the one the map keeps.
    return new Map(
      tasks.flatMap(({ id, findsRecordId, findsFieldKey }) =>
        findsRecordId === null || findsFieldKey === null
          ? []
          : [[foundKeyDateKey({ recordId: findsRecordId, fieldKey: findsFieldKey }), id] as const],
      ),
    );
  }
}
