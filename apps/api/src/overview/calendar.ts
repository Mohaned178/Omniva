import { Injectable } from '@nestjs/common';
import {
  addCalendarDays,
  dayOfIso,
  instantAt,
  isoDayOf,
  keyDateOccurrencesWithin,
  type DayWindow,
} from '@omniva/domain-rules';
import type { Calendar, CalendarEntry, CalendarQuery } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { KeyDateReader, type RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import { TypeCatalog } from '../records/type-catalog.js';

/**
 * The calendar (spec I126): the Events and Key dates of the records in use between two days,
 * each recurring one at every occurrence in the range, narrowed by module or Type. It reads
 * only the Key-date collection, where an Event's start is a Key date too.
 */
@Injectable()
export class WorkspaceCalendar {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly keyDates: KeyDateReader,
    private readonly types: TypeCatalog,
  ) {}

  async between(access: WorkspaceAccess, query: CalendarQuery): Promise<Calendar> {
    const from = dayOfIso(query.from);
    const to = dayOfIso(query.to);
    const window: DayWindow = { from, until: addCalendarDays(to, 1) };
    const dated = await this.database.$scopedTransaction(access, (transaction) =>
      this.keyDates.datedWithin(transaction, access.workspaceId, {
        from,
        to,
        includeRepeating: true,
      }),
    );
    const entries = dated
      .filter((keyDate) => this.isWanted(keyDate, query))
      .flatMap((keyDate) => entriesOf(keyDate, window));
    return { entries: entries.sort(soonestFirst) };
  }

  /** Whether the Key date's record is in the module asked for, at home or also shown there. */
  private isWanted({ record }: RemindableKeyDate, { module, typeKey }: CalendarQuery): boolean {
    if (typeKey !== undefined && record.typeKey !== typeKey) return false;
    if (module === undefined) return true;
    return record.homeModule === module || this.types.keysShownIn(module).includes(record.typeKey);
  }
}

function entriesOf(keyDate: RemindableKeyDate, window: DayWindow): CalendarEntry[] {
  const { date, recurrence, time, record } = keyDate;
  if (date === undefined) return [];
  const days = keyDateOccurrencesWithin(
    { day: date.day, ...(recurrence !== undefined && { recurrence }) },
    window,
  );
  return days.map((day) => ({
    // An Event's start is its Key date; every other Key date is a date that matters.
    kind: record.block === 'event' ? ('event' as const) : ('keyDate' as const),
    recordId: keyDate.recordId,
    recordTitle: record.title,
    typeKey: record.typeKey,
    module: record.homeModule,
    fieldKey: keyDate.fieldKey,
    date: isoDayOf(day),
    precision: date.precision,
    startsAt: time === undefined ? null : instantAt(day, time).toISOString(),
    timeZone: time?.timeZone ?? null,
  }));
}

function soonestFirst(a: CalendarEntry, b: CalendarEntry): number {
  return (
    a.date.localeCompare(b.date) ||
    (a.startsAt ?? '').localeCompare(b.startsAt ?? '') ||
    a.recordId.localeCompare(b.recordId) ||
    a.fieldKey.localeCompare(b.fieldKey)
  );
}
