import { Injectable } from '@nestjs/common';
import {
  instantAt,
  isoDayOf,
  keyDateOccurrencesWithin,
  occurrenceWindowFrom,
  type DayWindow,
} from '@omniva/domain-rules';
import type { CalendarDate, Occurrence, RecordOccurrences } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { KeyDateReader, type RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import { WorkspaceToday } from './workspace-today.js';

/**
 * A record's occurrences in the occurrence window (GLOSSARY.md, Occurrence window): the thirteen
 * months from the workspace's today. A date-only occurrence is a day with no time zone; a Timed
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
    const window = occurrenceWindowFrom(await this.today.of(access.workspaceId));
    const keyDates = await this.database.$scopedTransaction(access, (transaction) =>
      this.keyDates.ofKnownRecord(transaction, access.workspaceId, recordId),
    );
    const occurrences = keyDates.flatMap((keyDate) => occurrencesOf(keyDate, window));
    return { occurrences: occurrences.sort(soonestFirst) };
  }
}

function occurrencesOf(keyDate: RemindableKeyDate, window: DayWindow): Occurrence[] {
  const { date, recurrence, time } = keyDate;
  if (date === undefined) return [];
  const days = keyDateOccurrencesWithin(
    { day: date.day, ...(recurrence !== undefined && { recurrence }) },
    window,
  );
  return days.map((day: CalendarDate) => ({
    fieldKey: keyDate.fieldKey,
    date: isoDayOf(day),
    precision: date.precision,
    startsAt:
      time === undefined ? null : instantAt(day, time.minuteOfDay, time.timeZone).toISOString(),
    timeZone: time?.timeZone ?? null,
  }));
}

function soonestFirst(a: Occurrence, b: Occurrence): number {
  return a.date.localeCompare(b.date) || a.fieldKey.localeCompare(b.fieldKey);
}
