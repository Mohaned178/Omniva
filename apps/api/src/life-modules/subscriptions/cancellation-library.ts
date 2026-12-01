import { Injectable } from '@nestjs/common';
import { dayNumberOf, isoDayOf, lifecycleAfterCancellationStep } from '@omniva/domain-rules';
import {
  MAX_RECORD_TITLE_LENGTH,
  type CancellationStarted,
  type RecordView,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { KeyDateReader } from '../../records/key-dates/key-date-reader.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordLinks } from '../../records/links/record-links.js';
import { TypeCatalog } from '../../records/type-catalog.js';

const TASK_TYPE_KEY = 'task';
/** The field of a Subscription & Services Type where the user writes how to cancel. */
const HOW_TO_CANCEL_FIELD = 'howToCancel';

/** The title of the Task that carries out a cancellation. */
function cancellationTaskTitle(title: string): string {
  return `Cancel ${title}`.slice(0, MAX_RECORD_TITLE_LENGTH);
}

/**
 * A member cancelling an Obligation, safely (spec H3 105, GLOSSARY.md, Cancellation): starting
 * makes it ending and makes a Task, and only the member's confirmation makes it ended. Omniva
 * never ends anything on its own (CODING_STANDARDS §7, ask, never assume).
 */
@Injectable()
export class CancellationLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
    private readonly keyDates: KeyDateReader,
    private readonly types: TypeCatalog,
  ) {}

  /**
   * Marks the Obligation ending, makes a Task to cancel it, due on its next Key date, linked to
   * it, and says how to cancel from the member's own notes on the record. All of it is saved
   * together or not at all.
   */
  async start(access: WorkspaceAccess, recordId: string): Promise<CancellationStarted> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const record = await this.changes.changeLifecycleState(
        transaction,
        access,
        recordId,
        (state) => (state === null ? undefined : lifecycleAfterCancellationStep(state, 'start')),
      );
      const howToCancel = howToCancelOf(record);
      const dueOn = await this.nextKeyDateOf(transaction, access, record);
      const task = await this.changes.createIn(transaction, access, {
        typeKey: TASK_TYPE_KEY,
        title: cancellationTaskTitle(record.title),
        fields: {
          ...(dueOn !== undefined && { dueOn }),
          ...(howToCancel !== null && { details: howToCancel }),
        },
        // The date is the Obligation's own, even if it has passed already: the Task is then overdue.
        acknowledgeImplausibleDates: true,
      });
      await this.links.createIn(transaction, access, task.id, {
        toRecordId: record.id,
        relationship: 'related_to',
      });
      return { howToCancel, task, record };
    });
  }

  /** Ends it, because the member confirmed it really has; its cancellation Task is then done. */
  async confirm(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.endIn(transaction, access, recordId, 'confirm'),
    );
  }

  /**
   * As `confirm`, for a member who says it has ended though no cancellation was started here,
   * as when asked on disposing of the Item it belongs to. Saved with what else the caller does.
   */
  async confirmEndedIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<RecordView> {
    return this.endIn(transaction, access, recordId, 'end');
  }

  private async endIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    step: 'confirm' | 'end',
  ): Promise<RecordView> {
    const record = await this.changes.changeLifecycleState(
      transaction,
      access,
      recordId,
      (state) => (state === null ? undefined : lifecycleAfterCancellationStep(state, step)),
    );
    await this.finishTasksOf(transaction, access, record);
    return record;
  }

  /** Puts an ending Obligation back in use, because the member decided to keep it. */
  async withdraw(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.changes.changeLifecycleState(transaction, access, recordId, (state) =>
        lifecycleAfterCancellationStep(state, 'withdraw'),
      ),
    );
  }

  /** The day of the record's next Key date, the one that repeats if it has one. */
  private async nextKeyDateOf(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { id, typeKey }: RecordView,
  ): Promise<string | undefined> {
    const repeating = this.types.find(typeKey)?.recurringKeyDateField;
    const dated = (await this.keyDates.ofRecord(transaction, access.workspaceId, id)).flatMap(
      ({ fieldKey, date }) => (date === undefined ? [] : [{ fieldKey, day: date.day }]),
    );
    const next =
      dated.find(({ fieldKey }) => fieldKey === repeating) ??
      dated.toSorted((a, b) => dayNumberOf(a.day) - dayNumberOf(b.day))[0];
    return next === undefined ? undefined : isoDayOf(next.day);
  }

  /** The Tasks made to cancel the record that are still open are done, as it has ended. */
  private async finishTasksOf(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { id, title }: RecordView,
  ): Promise<void> {
    const { links } = await this.links.listIn(transaction, access, id);
    const taskTitle = cancellationTaskTitle(title);
    for (const { record } of links) {
      if (record.typeKey !== TASK_TYPE_KEY || record.title !== taskTitle) continue;
      await this.changes.changeLifecycleState(transaction, access, record.id, (state) =>
        state === 'open' ? 'done' : (state ?? undefined),
      );
    }
  }
}

/** What the member wrote on the record about how to cancel, or null when they wrote nothing. */
function howToCancelOf({ fields }: RecordView): string | null {
  const text = fields[HOW_TO_CANCEL_FIELD];
  return typeof text === 'string' && text.trim() !== '' ? text : null;
}
