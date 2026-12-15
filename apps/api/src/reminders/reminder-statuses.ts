import { Injectable } from '@nestjs/common';
import {
  dayOfIso,
  isEarlierOccurrence,
  isoDayOf,
  isSnoozeAhead,
  isSnoozeWithinDate,
  type DatedKeyDate,
} from '@omniva/domain-rules';
import type { ReminderStatus, SetReminderStatusRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { KeyDateReader } from '../records/key-dates/key-date-reader.js';
import { KeyDateNotFound } from './errors/key-date-not-found.js';
import { SnoozeNotAhead } from './errors/snooze-not-ahead.js';
import { SnoozePastDate } from './errors/snooze-past-date.js';
import type { Occurrence } from './occurrence.js';
import { ReminderSchedule } from './reminder-schedule.js';
import { WorkspaceToday } from './workspace-today.js';

/**
 * A member handling, snoozing or reopening a Key date's reminder (spec D57). The record's due
 * notices are rebuilt in the same transaction, so a handled or snoozed reminder cannot go out
 * a moment later.
 */
@Injectable()
export class ReminderStatuses {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly keyDates: KeyDateReader,
    private readonly schedule: ReminderSchedule,
    private readonly clock: Clock,
    private readonly today: WorkspaceToday,
    private readonly productEvents: ProductEvents,
  ) {}

  async set(
    access: WorkspaceAccess,
    { recordId, fieldKey }: { readonly recordId: string; readonly fieldKey: string },
    request: SetReminderStatusRequest,
  ): Promise<ReminderStatus> {
    const now = this.clock.now();
    const snoozedUntil = request.status === 'snoozed' ? request.until : null;
    // A snooze is counted from the user's own today, in their time zone.
    const today = await this.today.of(access.workspaceId);
    if (snoozedUntil !== null && !isSnoozeAhead(dayOfIso(snoozedUntil), today)) {
      throw new SnoozeNotAhead('A snooze must end after today.');
    }
    return this.database.$scopedTransaction(access, async (transaction) => {
      const { occurrence, keyDate } = await this.currentOccurrence(
        transaction,
        access.workspaceId,
        { recordId, fieldKey, date: request.date },
      );
      // Whether the day is within the date needs the date's precision, which the record knows.
      if (snoozedUntil !== null && !isSnoozeWithinDate(dayOfIso(snoozedUntil), keyDate)) {
        throw new SnoozePastDate('A snooze must not end after the date it is about.');
      }
      const where = { workspaceId: access.workspaceId, ...occurrence };
      // An open reminder is one the user has done nothing about, which has no row.
      if (request.status === 'open') {
        await transaction.reminderHandling.deleteMany({ where });
      } else {
        const handling = {
          status: request.status,
          snoozedUntil: snoozedUntil === null ? null : dateColumnOf(dayOfIso(snoozedUntil)),
          changedAt: now,
        };
        await transaction.reminderHandling.upsert({
          where: { recordId_fieldKey_occursOn: occurrence },
          create: { ...where, ...handling },
          update: handling,
        });
      }
      await this.schedule.rebuild(transaction, access.workspaceId, recordId);
      if (request.status === 'handled' && isoDayOf(today) < request.date) {
        await this.noteSaveIfReminded(transaction, access, occurrence);
      }
      return { recordId, fieldKey, date: request.date, status: request.status, snoozedUntil };
    });
  }

  /**
   * A reminder that came and is handled before its date is a Save (GLOSSARY.md), counted once
   * for the occurrence however often it is reopened and handled again.
   */
  private async noteSaveIfReminded(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    occurrence: Occurrence,
  ): Promise<void> {
    const reminded = await transaction.reminderDelivery.count({
      where: { workspaceId: access.workspaceId, ...occurrence },
    });
    if (reminded === 0) return;
    const { recordId, fieldKey, occursOn } = occurrence;
    await this.productEvents.note(transaction, {
      name: 'save',
      userId: access.userId,
      recordId,
      once: [recordId, fieldKey, occursOn.toISOString()],
    });
  }

  /**
   * The occurrence the user acted on: the Key date's day as the record has it now, or for a
   * recurring date one of its earlier occurrences, whose reminder stays until it is handled. With
   * it comes the date that occurrence is, which limits a snooze.
   */
  private async currentOccurrence(
    transaction: DatabaseTransaction,
    workspaceId: string,
    { recordId, fieldKey, date }: { recordId: string; fieldKey: string; date: string },
  ): Promise<{ readonly occurrence: Occurrence; readonly keyDate: DatedKeyDate }> {
    const keyDate = (await this.keyDates.ofRecord(transaction, workspaceId, recordId)).find(
      (candidate) => candidate.fieldKey === fieldKey,
    );
    const current = keyDate?.date;
    if (current === undefined) {
      throw new KeyDateNotFound('The record has no such Key date on that day.');
    }
    const day = dayOfIso(date);
    const isEarlier =
      keyDate?.recurrence !== undefined &&
      isEarlierOccurrence(keyDate.recurrence, current.day, day);
    if (isoDayOf(current.day) !== date && !isEarlier) {
      throw new KeyDateNotFound('The record has no such Key date on that day.');
    }
    return {
      occurrence: { recordId, fieldKey, occursOn: dateColumnOf(day) },
      keyDate: isEarlier ? { precision: 'exact', day } : { precision: current.precision, day },
    };
  }
}
