import { Injectable } from '@nestjs/common';
import { formatTimedValue, isoDayOf, parseTimedValue } from '@omniva/domain-rules';
import {
  RecordFieldsSchema,
  type CalendarDate,
  type FieldChange,
  type LifecycleState,
  type RecordFields,
  type RecordView,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordChangeAnnouncer } from './change-notifications/record-change-announcer.js';
import { ChangedSinceAutomaticChange } from './errors/changed-since-automatic-change.js';
import { exactDayOf } from './key-dates/exact-day-of.js';
import { KeyDateCollection, type KeyDateOfRecord } from './key-dates/key-date-collection.js';
import type { KeyDateKey } from './key-dates/passed-key-dates.js';
import { lockRecord } from './lock-record.js';
import { RecordChangeLog } from './record-change-log.js';
import { oneFieldChange } from './record-field-changes.js';
import { RecordViews } from './record-views.js';
import { STORED_RECORD_SELECT, storedRecordOf } from './stored-record.js';

/** An automatic change being undone, and what puts the record back as it was. */
interface Restoring extends KeyDateKey {
  readonly automaticChangeId: string;
  readonly restore: { readonly fields: RecordFields } | { readonly lifecycleState: LifecycleState };
  /** What the undo altered, for the record's history. */
  readonly changes: readonly FieldChange[];
}

/**
 * Records core's interface for the changes Omniva makes to records on its own, for Automation
 * (GLOSSARY.md, Automatic change), and for undoing them. Each works inside the caller's
 * transaction with the record locked, and notes the change there: on the Activity Timeline,
 * and as a durable change notification (ADR 0008).
 */
@Injectable()
export class AutomaticRecordChanges {
  constructor(
    private readonly keyDates: KeyDateCollection,
    private readonly changeLog: RecordChangeLog,
    private readonly announcer: RecordChangeAnnouncer,
    private readonly views: RecordViews,
    private readonly clock: Clock,
  ) {}

  /**
   * Moves a recurring Event's Key date on to its next occurrence once the last has passed. The
   * record itself is unchanged, so nothing goes on the Activity Timeline; the change is still
   * announced, so what derives from Key dates, such as its reminders, follows (ADR 0008).
   */
  async moveToNextOccurrence(
    transaction: DatabaseTransaction,
    change: KeyDateOfRecord & { readonly to: CalendarDate },
  ): Promise<void> {
    await this.keyDates.moveToOccurrence(transaction, change);
    await this.announcer.announce(transaction, {
      workspaceId: change.workspaceId,
      recordId: change.recordId,
      action: 'moved_to_next_occurrence',
      occurredAt: this.clock.now().toISOString(),
    });
  }

  /** Moves an auto-renewing renewal on to the occurrence given (GLOSSARY.md, Auto-roll). */
  async rollForward(
    transaction: DatabaseTransaction,
    change: KeyDateOfRecord & { readonly to: CalendarDate; readonly automaticChangeId: string },
  ): Promise<void> {
    const { workspaceId, recordId, fieldKey, to, automaticChangeId } = change;
    const record = await storedRecordOf(transaction, { workspaceId }, recordId);
    const fields = RecordFieldsSchema.parse(record.fields);
    const now = this.clock.now();
    const rolledTo = valueOnDay(fields[fieldKey], to);
    await transaction.record.update({
      where: { id: recordId },
      data: { fields: { ...fields, [fieldKey]: rolledTo }, updatedAt: now },
    });
    await this.keyDates.moveToOccurrence(transaction, { workspaceId, recordId, fieldKey, to });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'rolled_forward',
      actorUserId: null,
      occurredAt: now,
      automaticChangeId,
      changes: oneFieldChange(`fields.${fieldKey}`, fields[fieldKey] ?? null, rolledTo),
    });
  }

  /**
   * Marks the record expired once its action-required renewal has passed (GLOSSARY.md,
   * Expired). Its date stays as it was: only the user can give it a new one.
   */
  async expire(
    transaction: DatabaseTransaction,
    change: KeyDateOfRecord & {
      readonly replacedState: LifecycleState;
      readonly automaticChangeId: string;
    },
  ): Promise<void> {
    const { workspaceId, recordId, fieldKey, replacedState, automaticChangeId } = change;
    const now = this.clock.now();
    await transaction.record.update({
      where: { id: recordId },
      data: { lifecycleState: 'expired', updatedAt: now },
    });
    await this.keyDates.clearPassing(transaction, { workspaceId, recordId, fieldKey });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'expired',
      actorUserId: null,
      occurredAt: now,
      automaticChangeId,
      changes: oneFieldChange('lifecycleState', replacedState, 'expired'),
    });
  }

  /**
   * Puts a rolled renewal back on the day it had, as the member's own change, if the record
   * still shows the day the roll moved it to. Omniva does not roll that occurrence again.
   */
  async undoRoll(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    change: KeyDateKey & {
      readonly from: CalendarDate;
      readonly to: CalendarDate;
      readonly automaticChangeId: string;
    },
  ): Promise<RecordView> {
    const { recordId, fieldKey, from, to } = change;
    await lockRecord(transaction, access.workspaceId, recordId);
    const record = await storedRecordOf(transaction, access, recordId);
    const fields = RecordFieldsSchema.parse(record.fields);
    const day = exactDayOf(fields[fieldKey]);
    if (day === undefined || isoDayOf(day) !== isoDayOf(to)) {
      // The user gave it another date, or a later roll moved it on; that change comes first.
      throw new ChangedSinceAutomaticChange('The date has moved since it was rolled.');
    }
    await this.keyDates.moveToOccurrence(transaction, {
      workspaceId: access.workspaceId,
      recordId,
      fieldKey,
      to: from,
    });
    const rolledBack = valueOnDay(fields[fieldKey], from);
    return this.restore(transaction, access, {
      ...change,
      restore: { fields: { ...fields, [fieldKey]: rolledBack } },
      changes: oneFieldChange(`fields.${fieldKey}`, fields[fieldKey] ?? null, rolledBack),
    });
  }

  /**
   * Brings an expired record back to the state it had, as the member's own change, if it is
   * still expired. Omniva does not expire it again for that date.
   */
  async undoExpiry(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    change: KeyDateKey & {
      readonly replacedState: LifecycleState;
      readonly automaticChangeId: string;
    },
  ): Promise<RecordView> {
    const locked = await lockRecord(transaction, access.workspaceId, change.recordId);
    if (locked?.lifecycleState !== 'expired') {
      throw new ChangedSinceAutomaticChange('The record has changed since it expired.');
    }
    return this.restore(transaction, access, {
      ...change,
      restore: { lifecycleState: change.replacedState },
      changes: oneFieldChange('lifecycleState', 'expired', change.replacedState),
    });
  }

  /** Notes that a passed Key date calls for nothing more, as when its change was undone. */
  async clearPassing(transaction: DatabaseTransaction, keyDate: KeyDateOfRecord): Promise<void> {
    await this.keyDates.clearPassing(transaction, keyDate);
  }

  /** Writes what an undo puts back, clears its date's passing and notes the member's undo. */
  private async restore(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { recordId, fieldKey, automaticChangeId, restore, changes }: Restoring,
  ): Promise<RecordView> {
    const { workspaceId } = access;
    const now = this.clock.now();
    const restored = await transaction.record.update({
      where: { id: recordId },
      data: { ...restore, updatedAt: now },
      select: STORED_RECORD_SELECT,
    });
    await this.keyDates.clearPassing(transaction, { workspaceId, recordId, fieldKey });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'undone',
      actorUserId: access.userId,
      occurredAt: now,
      automaticChangeId,
      changes,
    });
    return this.views.of(transaction, workspaceId, restored);
  }
}

/** The field's value moved to another day, keeping a Timed Event's time and zone. */
function valueOnDay(value: string | number | undefined, day: CalendarDate): string {
  const timed = typeof value === 'string' ? parseTimedValue(value) : undefined;
  if (timed === undefined) return isoDayOf(day);
  return formatTimedValue({ date: day, minuteOfDay: timed.minuteOfDay, timeZone: timed.timeZone });
}
