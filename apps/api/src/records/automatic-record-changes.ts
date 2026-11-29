import { Injectable } from '@nestjs/common';
import { formatTimedValue, isoDayOf, parseTimedValue } from '@omniva/domain-rules';
import { RecordFieldsSchema, type CalendarDate } from '@omniva/schemas';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { KeyDateCollection } from './key-dates/key-date-collection.js';
import type { KeyDateKey } from './key-dates/passed-key-dates.js';
import { RecordChangeLog } from './record-change-log.js';
import { storedRecordOf } from './stored-record.js';

/** A Key date of a record in a workspace. */
interface KeyDateIn extends KeyDateKey {
  readonly workspaceId: string;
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
    private readonly clock: Clock,
  ) {}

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
   * Notes that a passed Key date calls for nothing more, as when Omniva made its change for
   * that occurrence already and the user undid it.
   */
  async settlePassing(transaction: DatabaseTransaction, keyDate: KeyDateIn): Promise<void> {
    await this.keyDates.settlePassing(transaction, keyDate);
  }
}

/** The field's value moved to another day, keeping a Timed Event's time and zone. */
function valueOnDay(value: string | number | undefined, day: CalendarDate): string {
  const timed = typeof value === 'string' ? parseTimedValue(value) : undefined;
  if (timed === undefined) return isoDayOf(day);
  return formatTimedValue({ date: day, minuteOfDay: timed.minuteOfDay, timeZone: timed.timeZone });
}
