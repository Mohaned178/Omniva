import { Injectable } from '@nestjs/common';
import {
  isoDayOf,
  keyDateValueOf,
  lifecycleAfterDone,
  lifecycleAfterReopening,
  nextDueAfterDone,
} from '@omniva/domain-rules';
import type { RecordView } from '@omniva/schemas';
import { ActivityTimeline } from '../../history/activity-timeline.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordLookup, type LookedUpRecord } from '../../records/record-lookup.js';
import { WorkspaceToday } from '../../reminders/workspace-today.js';
import { NotATask } from './errors/not-a-task.js';
import { TASK_DUE_FIELD } from './productivity-pack.js';

const TASK_BLOCK = 'task';

/**
 * A member finishing a Task or taking it up again (spec H116, GLOSSARY.md, Lifecycle state). A
 * Task that repeats is never done for good: finishing it moves its due date on to the next
 * occurrence and it stays open. Records core makes each change and notes it (ADR 0008).
 */
@Injectable()
export class TaskLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly lookup: RecordLookup,
    private readonly workspaceToday: WorkspaceToday,
    private readonly timeline: ActivityTimeline,
  ) {}

  /** Marks the Task done, or moves a repeating Task on to its next due date, still open. */
  async markDone(access: WorkspaceAccess, taskId: string): Promise<RecordView> {
    const today = await this.workspaceToday.of(access.workspaceId);
    return this.database.$scopedTransaction(access, async (transaction) => {
      const { record, recurrence } = await this.taskIn(transaction, access, taskId);
      const dueValue = record.fields[TASK_DUE_FIELD];
      const due = typeof dueValue === 'string' ? keyDateValueOf(dueValue) : undefined;
      if (
        record.lifecycleState === 'open' &&
        recurrence !== undefined &&
        due?.precision === 'exact'
      ) {
        const next = nextDueAfterDone(recurrence, { due: due.date, today });
        return this.changes.updateIn(
          transaction,
          access,
          taskId,
          {
            fields: { ...record.fields, [TASK_DUE_FIELD]: isoDayOf(next) },
            acknowledgeImplausibleDates: true,
          },
          'done_repeating',
        );
      }
      return this.changes.changeLifecycleState(transaction, access, taskId, lifecycleAfterDone);
    });
  }

  /**
   * Brings a done Task back to open. A repeating Task that was just marked done never left open,
   * so reopening it puts back the due date it moved on from; any other open Task stays as it is.
   */
  async reopen(access: WorkspaceAccess, taskId: string): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const { record } = await this.taskIn(transaction, access, taskId);
      const latest = await this.timeline.latestFor(transaction, access.workspaceId, taskId);
      const movedOn = latest?.action === 'done_repeating' ? latest : undefined;
      const dueChange = movedOn?.changes.find(({ field }) => field === `fields.${TASK_DUE_FIELD}`);
      if (record.lifecycleState === 'open' && typeof dueChange?.before === 'string') {
        return this.changes.updateIn(transaction, access, taskId, {
          fields: { ...record.fields, [TASK_DUE_FIELD]: dueChange.before },
          acknowledgeImplausibleDates: true,
        });
      }
      return this.changes.changeLifecycleState(
        transaction,
        access,
        taskId,
        lifecycleAfterReopening,
      );
    });
  }

  /** The Task with this id in the workspace; any other record is refused. */
  private async taskIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    taskId: string,
  ): Promise<LookedUpRecord> {
    const found = await this.lookup.lockedInTransaction(transaction, access, taskId);
    if (found.block !== TASK_BLOCK) throw new NotATask('Only a Task can be done or open.');
    return found;
  }
}
