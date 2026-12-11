import { addCalendarDays, calendarDateIn, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, TimelineEntry } from '@omniva/schemas';

export interface DayOfChanges {
  /** The calendar day, `YYYY-MM-DD`, in the workspace's time zone. */
  readonly day: string;
  readonly entries: readonly TimelineEntry[];
}

/** The day each change happened on, in the workspace's time zone (never the device's). */
export function groupByDay(
  entries: readonly TimelineEntry[],
  timeZone: string,
): readonly DayOfChanges[] {
  const days: { day: string; entries: TimelineEntry[] }[] = [];
  for (const entry of entries) {
    const day = isoDayOf(calendarDateIn(new Date(entry.occurredAt), timeZone));
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

/** How a day is named: today, yesterday, or by its date. */
export function relativeDay(day: string, today: CalendarDate): 'today' | 'yesterday' | 'date' {
  if (day === isoDayOf(today)) return 'today';
  if (day === isoDayOf(addCalendarDays(today, -1))) return 'yesterday';
  return 'date';
}
