import { Injectable } from '@nestjs/common';
import {
  instantAt,
  isoDayOf,
  keyDateOccurrencesWithin,
  occurrenceWindowFrom,
  snoozeEndHolding,
  type DayWindow,
} from '@omniva/domain-rules';
import type { CalendarDate, Occurrence, RecordOccurrences } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { dateColumnOf } from '../platform/database/date-column.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { KeyDateReader, type RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import { handlingOf, type StoredHandling } from './stored-handling.js';
import { WorkspaceToday } from './workspace-today.js';

/**
 * A record's occurrences in the occurrence window (GLOSSARY.md, Occurrence window): the thirteen
 * months from the workspace's today, each with the day its reminder is snoozed until while a
 * snooze still holds it back. A date-only occurrence is a day with no time zone; a Timed
 * Event's keeps its local time in its own zone, so its instant follows that zone's clocks.
 */
@Injectable()
export class RecordOccurrenceWindow {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly keyDates: KeyDateReader,
    private readonly today: WorkspaceToday,
  ) {}

  async of(access: WorkspaceAccess, recordId: string): Promise<RecordOccurrences> {
    const today = await this.today.of(access.workspaceId);
    const window = occurrenceWindowFrom(today);
    const { keyDates, snoozes } = await this.database.$scopedTransaction(
      access,
      async (transaction) => ({
        keyDates: await this.keyDates.ofKnownRecord(transaction, access.workspaceId, recordId),
        snoozes: await transaction.reminderHandling.findMany({
          where: { workspaceId: access.workspaceId, recordId, status: 'snoozed' },
          select: { fieldKey: true, occursOn: true, status: true, snoozedUntil: true },
        }),
      }),
    );
    const occurrences = keyDates.flatMap((keyDate) =>
      occurrencesOf(keyDate, window, { today, stored: snoozes }),
    );
    return { occurrences: occurrences.sort(soonestFirst) };
  }
}

/** The snoozes stored for the record, and the day they are read against. */
interface Snoozes {
  readonly today: CalendarDate;
  readonly stored: readonly (StoredHandling & {
    readonly fieldKey: string;
    readonly occursOn: Date;
  })[];
}

function occurrencesOf(
  keyDate: RemindableKeyDate,
  window: DayWindow,
  snoozes: Snoozes,
): Occurrence[] {
  const { date, recurrence, time } = keyDate;
  if (date === undefined) return [];
  const snoozedUntilOf = (day: CalendarDate): CalendarDate | undefined => {
    const stored = snoozes.stored.find(
      (snooze) =>
        snooze.fieldKey === keyDate.fieldKey &&
        snooze.occursOn.getTime() === dateColumnOf(day).getTime(),
    );
    // Only the date as the record has it now can be month-only; its other occurrences are exact.
    const precision = isoDayOf(day) === isoDayOf(date.day) ? date.precision : 'exact';
    return snoozeEndHolding(handlingOf(stored), snoozes.today, { precision, day });
  };
  const days = keyDateOccurrencesWithin(
    { day: date.day, ...(recurrence !== undefined && { recurrence }) },
    window,
  );
  return days.map((day: CalendarDate) => ({
    fieldKey: keyDate.fieldKey,
    date: isoDayOf(day),
    precision: date.precision,
    startsAt: time === undefined ? null : instantAt(day, time).toISOString(),
    timeZone: time?.timeZone ?? null,
    snoozedUntil: dayOrNull(snoozedUntilOf(day)),
  }));
}

function soonestFirst(a: Occurrence, b: Occurrence): number {
  return a.date.localeCompare(b.date) || a.fieldKey.localeCompare(b.fieldKey);
}

function dayOrNull(day: CalendarDate | undefined): string | null {
  return day === undefined ? null : isoDayOf(day);
}
