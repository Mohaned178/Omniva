import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  calendarDateIn,
  calendarDateOf,
  initialLifecycleState,
  normalizedTags,
} from '@omniva/domain-rules';
import type {
  ActivityAction,
  CalendarDate,
  CreateRecordRequest,
  FieldChange,
  LifecycleState,
  RecordView,
  TypeDefinition,
  UpdateRecordRequest,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { changedRecordOf, isUnchanged } from './changed-record.js';
import { CoverPhotoFiles } from './cover-photo-files.js';
import { fieldChangesOf } from './record-field-changes.js';
import { LifecycleChangeRefused } from './errors/lifecycle-change-refused.js';
import { MeCannotBeArchived } from './errors/me-cannot-be-archived.js';
import { isMe } from './is-me.js';
import { UnknownType } from './errors/unknown-type.js';
import { assertPlausibleDates } from './key-dates/plausible-dates.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import { lifecycleOnSavedDates } from './key-dates/lifecycle-on-saved-dates.js';
import { lockRecord } from './lock-record.js';
import { WorkspaceTimeZone } from './workspace-time-zone.js';
import { RecordChangeLog } from './record-change-log.js';
import { keptRecurrenceOf, recurrenceColumnsOf } from './recurrence/kept-recurrence.js';
import { recurrenceForChange } from './recurrence/recurrence-for-change.js';
import {
  assertRemindersWithinCycle,
  defaultRemindersWithinCycle,
} from './recurrence/reminders-within-cycle.js';
import { RecordViews } from './record-views.js';
import { SensitiveFields, sensitiveKeysOf } from './sensitive-fields.js';
import {
  STORED_RECORD_SELECT,
  reminderRulesOf,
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
    private readonly sensitiveFields: SensitiveFields,
    private readonly views: RecordViews,
    private readonly clock: Clock,
    private readonly productEvents: ProductEvents,
    private readonly coverFiles: CoverPhotoFiles,
    private readonly timeZone: WorkspaceTimeZone,
  ) {}

  /** Today in the workspace's own time zone, read inside the caller's transaction. */
  private async todayIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
    now: Date,
  ): Promise<CalendarDate> {
    return calendarDateIn(now, await this.timeZone.timeZoneIn(transaction, workspaceId));
  }

  /** Creates a record of a Type; it lives in the Type's home module from the start. */
  async create(access: WorkspaceAccess, request: CreateRecordRequest): Promise<RecordView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.createIn(transaction, access, request),
    );
  }

  /** As `create`, inside the caller's transaction, so it is saved with what else the caller does. */
  async createIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    request: CreateRecordRequest,
  ): Promise<RecordView> {
    const { record, fields } = await this.insert(transaction, access, request);
    const view = toRecordView(record, fields);
    await this.noteChange(transaction, access, view, record, 'created');
    return view;
  }

  /**
   * Creates a record as one of a batch the caller notes as a whole, inside the caller's
   * transaction: the record's Key dates and change notification are kept as for any new record,
   * but its Activity Timeline entry is the caller's to write, once for the batch (spec L136).
   */
  async createInBatch(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    request: CreateRecordRequest,
  ): Promise<string> {
    const { record, fields } = await this.insert(transaction, access, request);
    await this.keepKeyDatesInStep(transaction, access, toRecordView(record, fields), record);
    await this.changeLog.announce(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      action: 'created',
      occurredAt: record.updatedAt,
    });
    return record.id;
  }

  private async insert(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    request: CreateRecordRequest,
  ): Promise<{ readonly record: StoredRecord; readonly fields: RecordView['fields'] }> {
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
    const id = randomUUID();
    const stored = await this.sensitiveFields.seal(transaction, { ...access, id, type }, fields);
    const record = await transaction.record.create({
      data: {
        id,
        workspaceId: access.workspaceId,
        block: type.block,
        typeKey: type.key,
        homeModule: type.homeModule,
        title: request.title,
        lifecycleState: lifecycleOnSavedDates({
          type,
          fields,
          lifecycleState: initialLifecycleState(type.block) ?? null,
          isArchived: false,
          recurrence,
          today: await this.todayIn(transaction, access.workspaceId, now),
        }),
        ...stored,
        tags: [...normalizedTags(request.tags ?? [])],
        customFields: request.customFields ?? [],
        reminderRules,
        ...recurrenceColumnsOf(recurrence),
        createdAt: now,
        updatedAt: now,
      },
      select: STORED_RECORD_SELECT,
    });
    await this.productEvents.note(transaction, {
      name: 'record-added',
      userId: access.userId,
      recordId: id,
    });
    return { record, fields };
  }

  /**
   * Moves a record to the lifecycle state `decide` picks for the one it is in, as the member's
   * own change, inside the caller's transaction. The record is locked first, so two changes
   * never cross; `decide` returning nothing means the change does not apply, which is refused,
   * and returning the state it is in leaves it as it is.
   */
  async changeLifecycleState(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    decide: (current: LifecycleState | null) => LifecycleState | undefined,
  ): Promise<RecordView> {
    await lockRecord(transaction, access.workspaceId, recordId);
    const stored = await storedRecordOf(transaction, access, recordId);
    const to = decide(stored.lifecycleState);
    if (to === undefined)
      throw new LifecycleChangeRefused('The record is not in a state this applies to.');
    // Staying where it is changes nothing, so nothing is noted.
    if (to === stored.lifecycleState) return this.views.of(transaction, access.workspaceId, stored);
    const record = await transaction.record.update({
      where: { id: recordId },
      data: { lifecycleState: to, updatedAt: this.clock.now() },
      select: STORED_RECORD_SELECT,
    });
    const view = await this.views.of(transaction, access.workspaceId, record);
    await this.noteChange(transaction, access, view, record, 'updated', [
      { field: 'lifecycleState', before: stored.lifecycleState, after: to },
    ]);
    return view;
  }

  /**
   * Takes away the record's reminder rules, as the member's own change inside the caller's
   * transaction, so none of its Key dates remind any more. A record without any is left as it is.
   */
  async stopRemindersIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<void> {
    await lockRecord(transaction, access.workspaceId, recordId);
    const stored = await storedRecordOf(transaction, access, recordId);
    if (reminderRulesOf(stored).length === 0) return;
    const record = await transaction.record.update({
      where: { id: recordId },
      data: { reminderRules: [], updatedAt: this.clock.now() },
      select: STORED_RECORD_SELECT,
    });
    const view = await this.views.of(transaction, access.workspaceId, record);
    await this.noteChange(transaction, access, view, record, 'updated');
  }

  /**
   * Changes a record's title, fields, reminder rules, recurrence or Cover photo
   * (`changedRecordOf`), which must be one of its own available images. An edit
   * that leaves everything as it was is not a change, so nothing is noted.
   */
  async update(
    access: WorkspaceAccess,
    recordId: string,
    request: UpdateRecordRequest,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.updateIn(transaction, access, recordId, request),
    );
  }

  /**
   * As `update`, inside the caller's transaction, so it is saved with what else the caller does.
   * The change is noted as `action`, `updated` unless the caller says what else it is.
   */
  async updateIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    request: UpdateRecordRequest,
    action: ActivityAction = 'updated',
  ): Promise<RecordView> {
    const stored = await storedRecordOf(transaction, access, recordId);
    const current = await this.views.of(transaction, access.workspaceId, stored);
    const type = await this.typeCalled(transaction, access, current.typeKey);
    const changed = changedRecordOf(type, stored, current, request);
    if (isUnchanged(current, stored, changed)) return current;
    if (changed.coverFileId !== null && changed.coverFileId !== current.coverFileId) {
      await this.coverFiles.require(transaction, {
        workspaceId: access.workspaceId,
        recordId,
        fileId: changed.coverFileId,
      });
    }
    const now = this.clock.now();
    if (request.acknowledgeImplausibleDates !== true) {
      assertPlausibleDates({
        type,
        fields: changed.fields,
        today: calendarDateOf(now),
        previousFields: current.fields,
      });
    }
    const { recurrence, fields, ...anatomy } = changed;
    // Only a new Key date can have just passed; an expiry the user undid stays undone through
    // other edits, as it does for the worker.
    const lifecycleState = hasNewKeyDate(type, current.fields, fields)
      ? lifecycleOnSavedDates({
          type,
          fields,
          lifecycleState: anatomy.lifecycleState,
          isArchived: stored.isArchived,
          recurrence,
          today: await this.todayIn(transaction, access.workspaceId, now),
        })
      : anatomy.lifecycleState;
    const sealed = await this.sensitiveFields.seal(
      transaction,
      { ...access, id: recordId, type },
      fields,
    );
    const record = await transaction.record.update({
      where: { id: recordId },
      data: {
        ...anatomy,
        lifecycleState,
        ...sealed,
        tags: [...anatomy.tags],
        ...recurrenceColumnsOf(recurrence),
        updatedAt: now,
      },
      select: STORED_RECORD_SELECT,
    });
    const updated = toRecordView(record, fields);
    const changes = fieldChangesOf(current, updated, { withheld: sensitiveKeysOf(type) });
    await this.noteChange(transaction, access, updated, record, action, changes);
    return updated;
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
      if (existing.isArchived === isArchived) {
        return this.views.of(transaction, access.workspaceId, existing);
      }
      if (isArchived) await this.assertNotMe(transaction, recordId);
      const record = await transaction.record.update({
        where: { id: recordId },
        data: { isArchived, updatedAt: this.clock.now() },
        select: STORED_RECORD_SELECT,
      });
      const view = await this.views.of(transaction, access.workspaceId, record);
      // Omniva leaves an archived record's dates alone, and takes them up again once it is back.
      await this.noteChange(transaction, access, view, record, action);
      return view;
    });
  }

  /** Me is a member's own Person record; it cannot be put away. */
  private async assertNotMe(transaction: DatabaseTransaction, recordId: string): Promise<void> {
    if (await isMe(transaction, recordId)) throw new MeCannotBeArchived('Me cannot be archived.');
  }

  /**
   * Notes the change the member just made to the record, inside its transaction, and keeps its
   * Key dates in step with it: they derive from its fields, rules, recurrence, lifecycle state
   * and archived flag, any of which the change may have moved.
   */
  private async noteChange(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    view: RecordView,
    record: StoredRecord,
    action: ActivityAction,
    changes: readonly FieldChange[] = [],
  ): Promise<void> {
    await this.keepKeyDatesInStep(transaction, access, view, record);
    await this.changeLog.note(transaction, {
      workspaceId: access.workspaceId,
      recordId: record.id,
      action,
      actorUserId: access.userId,
      occurredAt: record.updatedAt,
      changes,
    });
  }

  private async keepKeyDatesInStep(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    view: RecordView,
    record: StoredRecord,
  ): Promise<void> {
    const isReminding = await this.keyDates.keepInStepWith(transaction, {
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
    // The first time the record reminds of a day counts as a reminder set (M8), once per record.
    if (isReminding) {
      await this.productEvents.note(transaction, {
        name: 'reminder-set',
        userId: access.userId,
        recordId: record.id,
        once: [record.id],
      });
    }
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

/** Whether the change gives any of the Type's Key dates another value. */
function hasNewKeyDate(
  type: TypeDefinition,
  before: RecordView['fields'],
  after: RecordView['fields'],
): boolean {
  return type.keyDateFields.some((field) => before[field] !== after[field]);
}
