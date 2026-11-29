import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { calendarDateOf, initialLifecycleState } from '@omniva/domain-rules';
import {
  recordFieldsSchemaFor,
  reminderRulesSchemaFor,
  type ActivityAction,
  type CreateRecordRequest,
  type LifecycleState,
  type RecordFields,
  type RecordView,
  type ReminderRule,
  type TypeDefinition,
  type UpdateRecordRequest,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { parseInput } from '../platform/validation/parse-input.js';
import { UnknownType } from './errors/unknown-type.js';
import { assertPlausibleDates } from './key-dates/plausible-dates.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import { RecordChangeLog } from './record-change-log.js';
import {
  keptRecurrenceOf,
  recurrenceColumnsOf,
  type KeptRecurrence,
} from './recurrence/kept-recurrence.js';
import { recurrenceForChange } from './recurrence/recurrence-for-change.js';
import {
  assertRemindersWithinCycle,
  defaultRemindersWithinCycle,
} from './recurrence/reminders-within-cycle.js';
import {
  STORED_RECORD_SELECT,
  storedRecordOf,
  toRecordView,
  type StoredRecord,
} from './stored-record.js';
import { TypeCatalog } from './type-catalog.js';

/**
 * A member creating and changing records in their workspace. Each change is noted in the
 * same transaction that makes it (ADR 0008).
 */
@Injectable()
export class RecordChanges {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly types: TypeCatalog,
    private readonly changeLog: RecordChangeLog,
    private readonly keyDates: KeyDateCollection,
    private readonly clock: Clock,
  ) {}

  /** Creates a record of a Type; it lives in the Type's home module from the start. */
  async create(access: WorkspaceAccess, request: CreateRecordRequest): Promise<RecordView> {
    const type = this.typeCalled(request.typeKey);
    const fields = validFields(type, request.fields);
    const recurrence = recurrenceForChange({ type, fields, requested: request.recurrence });
    // Omniva sets the Type's default reminders on a new record unless the user chose their own
    // (spec D23, D47).
    const reminderRules =
      request.reminderRules === undefined
        ? defaultRemindersWithinCycle({
            type,
            recurrence,
            reminderRules: type.defaultReminderRules,
          })
        : validReminderRules(type, request.reminderRules);
    assertRemindersWithinCycle({ type, recurrence, reminderRules });
    const now = this.clock.now();
    if (request.acknowledgeImplausibleDates !== true) {
      assertPlausibleDates({ type, fields, today: calendarDateOf(now) });
    }
    return this.database.$scopedTransaction(access, async (transaction) => {
      const record = await transaction.record.create({
        data: {
          workspaceId: access.workspaceId,
          block: type.block,
          typeKey: type.key,
          homeModule: type.homeModule,
          title: request.title,
          lifecycleState: initialLifecycleState(type.block) ?? null,
          fields,
          reminderRules,
          ...recurrenceColumnsOf(recurrence),
          createdAt: now,
          updatedAt: now,
        },
        select: STORED_RECORD_SELECT,
      });
      await this.keepKeyDatesInStep(transaction, access, record, type, now);
      await this.noteChange(transaction, access, record, 'created');
      return toRecordView(record);
    });
  }

  /**
   * Changes a record's title, fields, reminder rules or recurrence; new fields or rules replace
   * the old ones as a whole. Giving an expired record's renewal a new date brings it back into
   * use (GLOSSARY.md, Expired). An edit that leaves everything as it was is not a change, so
   * nothing is noted.
   */
  async update(
    access: WorkspaceAccess,
    recordId: string,
    request: UpdateRecordRequest,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const stored = await storedRecordOf(transaction, access, recordId);
      const current = toRecordView(stored);
      const type = this.typeCalled(current.typeKey);
      const title = request.title ?? current.title;
      const fields =
        request.fields === undefined ? current.fields : validFields(type, request.fields);
      const recurrence = recurrenceForChange({
        type,
        fields,
        requested: request.recurrence,
        current: { recurrence: keptRecurrenceOf(stored), fields: current.fields },
      });
      const reminderRules =
        request.reminderRules === undefined
          ? current.reminderRules
          : validReminderRules(type, request.reminderRules);
      assertRemindersWithinCycle({ type, recurrence, reminderRules });
      const lifecycleState = lifecycleAfterChange(type, stored.lifecycleState, {
        before: current.fields,
        after: fields,
      });
      if (
        title === current.title &&
        isDeepStrictEqual(fields, current.fields) &&
        isDeepStrictEqual(reminderRules, current.reminderRules) &&
        isSameRecurrence(stored, recurrence) &&
        lifecycleState === stored.lifecycleState
      ) {
        return current;
      }
      const now = this.clock.now();
      if (request.acknowledgeImplausibleDates !== true) {
        assertPlausibleDates({
          type,
          fields,
          today: calendarDateOf(now),
          previousFields: current.fields,
        });
      }
      const record = await transaction.record.update({
        where: { id: recordId },
        data: {
          title,
          fields,
          reminderRules,
          lifecycleState,
          ...recurrenceColumnsOf(recurrence),
          updatedAt: now,
        },
        select: STORED_RECORD_SELECT,
      });
      await this.keepKeyDatesInStep(transaction, access, record, type, now);
      await this.noteChange(transaction, access, record, 'updated');
      return toRecordView(record);
    });
  }

  /**
   * Puts a record away (GLOSSARY.md, Archived), keeping everything: its fields, lifecycle
   * state, links and history.
   */
  async archive(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    return this.changeArchived(access, recordId, { isArchived: true, action: 'archived' });
  }

  /** Brings an archived record back into use. */
  async unarchive(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    return this.changeArchived(access, recordId, { isArchived: false, action: 'unarchived' });
  }

  /** Asking for the state a record is already in changes nothing, so nothing is noted. */
  private async changeArchived(
    access: WorkspaceAccess,
    recordId: string,
    { isArchived, action }: { readonly isArchived: boolean; readonly action: ActivityAction },
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const existing = await storedRecordOf(transaction, access, recordId);
      if (existing.isArchived === isArchived) return toRecordView(existing);
      const now = this.clock.now();
      const record = await transaction.record.update({
        where: { id: recordId },
        data: { isArchived, updatedAt: now },
        select: STORED_RECORD_SELECT,
      });
      // Omniva leaves an archived record's dates alone, and takes them up again once it is back.
      const type = this.typeCalled(record.typeKey);
      await this.keepKeyDatesInStep(transaction, access, record, type, now);
      await this.noteChange(transaction, access, record, action);
      return toRecordView(record);
    });
  }

  private async keepKeyDatesInStep(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    record: StoredRecord,
    type: TypeDefinition,
    now: Date,
  ): Promise<void> {
    const view = toRecordView(record);
    await this.keyDates.keepInStepWith(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      type,
      fields: view.fields,
      reminderRules: view.reminderRules,
      lifecycleState: record.lifecycleState,
      isArchived: record.isArchived,
      recurrence: keptRecurrenceOf(record),
      now,
    });
  }

  /** Notes the change the member just made to the record, inside its transaction. */
  private async noteChange(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    record: StoredRecord,
    action: ActivityAction,
  ): Promise<void> {
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      action,
      actorUserId: access.userId,
      occurredAt: record.updatedAt,
    });
  }

  private typeCalled(typeKey: string): TypeDefinition {
    const type = this.types.find(typeKey);
    if (!type) throw new UnknownType('No Type has this key.');
    return type;
  }
}

/**
 * The lifecycle state once the fields change: an expired record whose renewal or expiry the
 * user has given a new date is in use again, valid or active as its block starts.
 */
function lifecycleAfterChange(
  type: TypeDefinition,
  state: LifecycleState | null,
  { before, after }: { readonly before: RecordFields; readonly after: RecordFields },
): LifecycleState | null {
  const renewal = type.expiryKeyDateField ?? type.recurringKeyDateField;
  if (state !== 'expired' || renewal === undefined || before[renewal] === after[renewal]) {
    return state;
  }
  return initialLifecycleState(type.block) ?? null;
}

function isSameRecurrence(stored: StoredRecord, recurrence: KeptRecurrence | undefined): boolean {
  return isDeepStrictEqual(recurrenceColumnsOf(recurrence), {
    recurrenceRule: stored.recurrenceRule,
    recurrenceStartsOn: stored.recurrenceStartsOn,
    isAutoRenewing: stored.isAutoRenewing,
  });
}

/** The fields, validated against the record's Type definition (ADR 0011). */
function validFields(type: TypeDefinition, fields: RecordFields): RecordFields {
  return parseInput(recordFieldsSchemaFor(type), fields);
}

/**
 * The record's own reminder rules, validated against its Type, with a rule given twice kept
 * once, in the order given.
 */
function validReminderRules(
  type: TypeDefinition,
  rules: readonly ReminderRule[],
): readonly ReminderRule[] {
  const valid = parseInput(reminderRulesSchemaFor(type), rules);
  return valid.filter(
    (rule, index) =>
      valid.findIndex(
        ({ keyDateField, daysBefore }) =>
          keyDateField === rule.keyDateField && daysBefore === rule.daysBefore,
      ) === index,
  );
}
