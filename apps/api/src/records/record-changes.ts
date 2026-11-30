import { Injectable } from '@nestjs/common';
import { calendarDateOf, initialLifecycleState, normalizedTags } from '@omniva/domain-rules';
import type {
  ActivityAction,
  CreateRecordRequest,
  FieldChange,
  RecordView,
  TypeDefinition,
  UpdateRecordRequest,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { changedRecordOf, isUnchanged } from './changed-record.js';
import { fieldChangesOf } from './record-field-changes.js';
import { MeCannotBeArchived } from './errors/me-cannot-be-archived.js';
import { UnknownType } from './errors/unknown-type.js';
import { assertPlausibleDates } from './key-dates/plausible-dates.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import { RecordChangeLog } from './record-change-log.js';
import { keptRecurrenceOf, recurrenceColumnsOf } from './recurrence/kept-recurrence.js';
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
import { WorkspaceTypes } from './workspace-types.js';
import { validFields, validReminderRules } from './valid-record-input.js';

/**
 * A member creating and changing records in their workspace. Each change is noted in the
 * same transaction that makes it (ADR 0008).
 */
@Injectable()
export class RecordChanges {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly types: WorkspaceTypes,
    private readonly changeLog: RecordChangeLog,
    private readonly keyDates: KeyDateCollection,
    private readonly clock: Clock,
  ) {}

  /** Creates a record of a Type; it lives in the Type's home module from the start. */
  async create(access: WorkspaceAccess, request: CreateRecordRequest): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const type = await this.typeCalled(transaction, access, request.typeKey);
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
      const record = await transaction.record.create({
        data: {
          workspaceId: access.workspaceId,
          block: type.block,
          typeKey: type.key,
          homeModule: type.homeModule,
          title: request.title,
          lifecycleState: initialLifecycleState(type.block) ?? null,
          fields,
          tags: [...normalizedTags(request.tags ?? [])],
          customFields: request.customFields ?? [],
          reminderRules,
          ...recurrenceColumnsOf(recurrence),
          createdAt: now,
          updatedAt: now,
        },
        select: STORED_RECORD_SELECT,
      });
      await this.noteChange(transaction, access, record, 'created');
      return toRecordView(record);
    });
  }

  /**
   * Changes a record's title, fields, reminder rules or recurrence (`changedRecordOf`). An edit
   * that leaves everything as it was is not a change, so nothing is noted.
   */
  async update(
    access: WorkspaceAccess,
    recordId: string,
    request: UpdateRecordRequest,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const stored = await storedRecordOf(transaction, access, recordId);
      const current = toRecordView(stored);
      const type = await this.typeCalled(transaction, access, current.typeKey);
      const changed = changedRecordOf(type, stored, request);
      if (isUnchanged(current, stored, changed)) return current;
      const now = this.clock.now();
      if (request.acknowledgeImplausibleDates !== true) {
        assertPlausibleDates({
          type,
          fields: changed.fields,
          today: calendarDateOf(now),
          previousFields: current.fields,
        });
      }
      const { recurrence, ...anatomy } = changed;
      const record = await transaction.record.update({
        where: { id: recordId },
        data: {
          ...anatomy,
          tags: [...anatomy.tags],
          ...recurrenceColumnsOf(recurrence),
          updatedAt: now,
        },
        select: STORED_RECORD_SELECT,
      });
      const updated = toRecordView(record);
      await this.noteChange(
        transaction,
        access,
        record,
        'updated',
        fieldChangesOf(current, updated),
      );
      return updated;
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
      if (isArchived) await this.assertNotMe(transaction, recordId);
      const record = await transaction.record.update({
        where: { id: recordId },
        data: { isArchived, updatedAt: this.clock.now() },
        select: STORED_RECORD_SELECT,
      });
      // Omniva leaves an archived record's dates alone, and takes them up again once it is back.
      await this.noteChange(transaction, access, record, action);
      return toRecordView(record);
    });
  }

  /** Me is a member's own Person record; it cannot be put away. */
  private async assertNotMe(transaction: DatabaseTransaction, recordId: string): Promise<void> {
    const member = await transaction.member.findFirst({
      where: { personRecordId: recordId },
      select: { id: true },
    });
    if (member) throw new MeCannotBeArchived('Me cannot be archived.');
  }

  /**
   * Notes the change the member just made to the record, inside its transaction, and keeps its
   * Key dates in step with it: they derive from its fields, rules, recurrence, lifecycle state
   * and archived flag, any of which the change may have moved.
   */
  private async noteChange(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    record: StoredRecord,
    action: ActivityAction,
    changes: readonly FieldChange[] = [],
  ): Promise<void> {
    const view = toRecordView(record);
    await this.keyDates.keepInStepWith(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      type: await this.typeCalled(transaction, access, record.typeKey),
      fields: view.fields,
      reminderRules: view.reminderRules,
      lifecycleState: record.lifecycleState,
      isArchived: record.isArchived,
      recurrence: keptRecurrenceOf(record),
      now: record.updatedAt,
    });
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      action,
      actorUserId: access.userId,
      occurredAt: record.updatedAt,
      changes,
    });
  }

  private async typeCalled(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    typeKey: string,
  ): Promise<TypeDefinition> {
    const type = await this.types.find(transaction, access.workspaceId, typeKey);
    if (!type) throw new UnknownType('No Type has this key.');
    return type;
  }
}
