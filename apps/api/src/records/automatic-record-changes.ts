import { Injectable } from '@nestjs/common';
import { formatTimedValue, isoDayOf, parseTimedValue } from '@omniva/domain-rules';
import {
  RecordFieldsSchema,
  type CalendarDate,
  type LifecycleState,
  type RecordView,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordChangeAnnouncer } from './change-notifications/record-change-announcer.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import type { KeyDateKey } from './key-dates/passed-key-dates.js';
import { ChangedSinceAutomaticChange } from './errors/changed-since-automatic-change.js';
import { RecordChangeLog } from './record-change-log.js';
import { exactDayOf } from './recurrence/recurrence-for-change.js';
import { STORED_RECORD_SELECT, storedRecordOf, toRecordView } from './stored-record.js';

/** A Key date of a record in a workspace. */
interface KeyDateIn extends KeyDateKey {
  readonly workspaceId: string;
}

/** An expiry a member is undoing. */
interface ExpiryToUndo extends KeyDateKey {
  /** The state the record had before it expired. */
  readonly replacedState: LifecycleState;
  readonly automaticChangeId: string;
}

/** An auto-roll a member is undoing. */
interface RollToUndo extends KeyDateKey {
  /** The renewal's day before the roll, and the day the roll moved it to. */
  readonly from: CalendarDate;
  readonly to: CalendarDate;
  readonly automaticChangeId: string;
}

/**
 * Records core's interface for the changes Omniva makes to records on its own, for Automation
 * (GLOSSARY.md, Automatic change). Each works inside the caller's transaction, which has locked
 * the record, and notes the change there: on the Activity Timeline as made by Omniva, and as a
 * durable change notification (ADR 0008).
 */
@Injectable()
export class AutomaticRecordChanges {
  constructor(
    private readonly keyDates: KeyDateCollection,
    private readonly changeLog: RecordChangeLog,
    private readonly announcer: RecordChangeAnnouncer,
    private readonly clock: Clock,
  ) {}

  /**
   * Moves a recurring Event's Key date on to its next occurrence once the last has passed. The
   * record itself is unchanged, so nothing goes on the Activity Timeline; the change is still
   * announced, so what derives from Key dates, such as its reminders, follows (ADR 0008).
   */
  async moveToNextOccurrence(
    transaction: DatabaseTransaction,
    change: KeyDateIn & { readonly to: CalendarDate },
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
    change: KeyDateIn & { readonly to: CalendarDate; readonly automaticChangeId: string },
  ): Promise<void> {
    const { workspaceId, recordId, fieldKey, to, automaticChangeId } = change;
    const record = await storedRecordOf(transaction, { workspaceId }, recordId);
    const fields = RecordFieldsSchema.parse(record.fields);
    const now = this.clock.now();
    await transaction.record.update({
      where: { id: recordId },
      data: { fields: { ...fields, [fieldKey]: valueOnDay(fields[fieldKey], to) }, updatedAt: now },
    });
    await this.keyDates.moveToOccurrence(transaction, { workspaceId, recordId, fieldKey, to });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'rolled_forward',
      actorUserId: null,
      occurredAt: now,
      automaticChangeId,
    });
  }

  /**
   * Marks the record expired once its action-required renewal has passed (GLOSSARY.md,
   * Expired). Its date stays as it was: only the user can give it a new one.
   */
  async expire(
    transaction: DatabaseTransaction,
    change: KeyDateIn & { readonly automaticChangeId: string },
  ): Promise<void> {
    const { workspaceId, recordId, fieldKey, automaticChangeId } = change;
    const now = this.clock.now();
    await transaction.record.update({
      where: { id: recordId },
      data: { lifecycleState: 'expired', updatedAt: now },
    });
    await this.keyDates.settlePassing(transaction, { workspaceId, recordId, fieldKey });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'expired',
      actorUserId: null,
      occurredAt: now,
      automaticChangeId,
    });
  }

  /**
   * Brings an expired record back to the state it had, as the member's own change, if it is
   * still expired. Its date's passing stays settled: Omniva does not expire it again for it.
   */
  async undoExpiry(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { recordId, fieldKey, replacedState, automaticChangeId }: ExpiryToUndo,
  ): Promise<RecordView> {
    const { workspaceId } = access;
    await lockRecord(transaction, workspaceId, recordId);
    const record = await storedRecordOf(transaction, access, recordId);
    if (record.lifecycleState !== 'expired') {
      throw new ChangedSinceAutomaticChange('The record has been changed since it expired.');
    }
    const now = this.clock.now();
    const restored = await transaction.record.update({
      where: { id: recordId },
      data: { lifecycleState: replacedState, updatedAt: now },
      select: STORED_RECORD_SELECT,
    });
    await this.keyDates.settlePassing(transaction, { workspaceId, recordId, fieldKey });
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'undone',
      actorUserId: access.userId,
      occurredAt: now,
      automaticChangeId,
    });
    return toRecordView(restored);
  }

  /**
   * Puts a rolled renewal back on the day it had, as the member's own change, if the record
   * still shows the day the roll moved it to. The renewal's passing is settled: Omniva does
   * not roll that occurrence again.
   */
  async undoRoll(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    { recordId, fieldKey, from, to, automaticChangeId }: RollToUndo,
  ): Promise<RecordView> {
    const { workspaceId } = access;
    await lockRecord(transaction, workspaceId, recordId);
    const record = await storedRecordOf(transaction, access, recordId);
    const fields = RecordFieldsSchema.parse(record.fields);
    const day = exactDayOf(fields[fieldKey]);
    if (day === undefined || isoDayOf(day) !== isoDayOf(to)) {
      throw new ChangedSinceAutomaticChange('The date has been changed since it was rolled.');
    }
    const now = this.clock.now();
    const restored = await transaction.record.update({
      where: { id: recordId },
      data: {
        fields: { ...fields, [fieldKey]: valueOnDay(fields[fieldKey], from) },
        updatedAt: now,
      },
      select: STORED_RECORD_SELECT,
    });
    const keyDate = { workspaceId, recordId, fieldKey };
    await this.keyDates.moveToOccurrence(transaction, { ...keyDate, to: from });
    await this.keyDates.settlePassing(transaction, keyDate);
    await this.changeLog.note(transaction, {
      workspaceId,
      recordId,
      action: 'undone',
      actorUserId: access.userId,
      occurredAt: now,
      automaticChangeId,
    });
    return toRecordView(restored);
  }

  /**
   * Notes that a passed Key date calls for nothing more, as when Omniva made its change for
   * that occurrence already and the user undid it.
   */
  async settlePassing(transaction: DatabaseTransaction, keyDate: KeyDateIn): Promise<void> {
    await this.keyDates.settlePassing(transaction, keyDate);
  }
}

/** Waits for any change in progress on the record, and holds it until the caller commits. */
async function lockRecord(
  transaction: DatabaseTransaction,
  workspaceId: string,
  recordId: string,
): Promise<void> {
  await transaction.$queryRaw`
    SELECT id FROM record WHERE workspace_id = ${workspaceId} AND id = ${recordId} FOR UPDATE`;
}

/** The field's value moved to another day, keeping a Timed Event's time and zone. */
function valueOnDay(value: string | number | undefined, day: CalendarDate): string {
  const timed = typeof value === 'string' ? parseTimedValue(value) : undefined;
  if (timed === undefined) return isoDayOf(day);
  return formatTimedValue({ date: day, minuteOfDay: timed.minuteOfDay, timeZone: timed.timeZone });
}
