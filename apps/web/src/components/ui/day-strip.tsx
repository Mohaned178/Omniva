import { addCalendarDays, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, LifeModule } from '@omniva/schemas';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { distinctMarks, EntryMark } from './entry-mark';

/** What happens on a day: an Event (a circle) or a Key date (a diamond), in its area's ink. */
export interface DayStripEntry {
  /** The day it falls on, as `2026-12-09`. */
  readonly date: string;
  readonly kind: 'event' | 'keyDate';
  readonly module: LifeModule;
  /** What a screen reader hears for it: "Netflix renews". */
  readonly label: string;
}

const DEFAULT_DAYS = 14;
const SATURDAY = 6;
const SUNDAY = 0;

/**
 * A run of days from `start`, one narrow cell each: the day's number, today tinted, weekends
 * shaded, and under a day with something on it a mark in the area's ink. The mark's shape and
 * its colour both say what kind of entry it is (a circle for an Event, a diamond for a Key
 * date), so neither is the only signal. A day with entries is a link, named in full
 * ("Wednesday 9 December: Netflix renews"); the others are plain. The Overview's "Next 14 days"
 * uses it, and the Calendar's strip is the same piece.
 */
export function DayStrip({
  start,
  days = DEFAULT_DAYS,
  entries,
  label,
  dayName,
  hrefFor,
  className,
}: {
  readonly start: CalendarDate;
  readonly days?: number;
  readonly entries: readonly DayStripEntry[];
  /** What the strip is, for a screen reader: "The next 14 days". */
  readonly label: string;
  /** A day in full words for a screen reader, from its ISO date: "Wednesday 9 December". */
  readonly dayName: (isoDate: string) => string;
  /** Where a day with entries leads. */
  readonly hrefFor: (isoDate: string) => string;
  readonly className?: string;
}) {
  const cells = Array.from({ length: days }, (_, offset) => addCalendarDays(start, offset));
  return (
    <div className="@container">
      <ol
        aria-label={label}
        data-slot="day-strip"
        className={cn('grid grid-cols-7 gap-1 @min-[332px]:grid-cols-14', className)}
      >
        {cells.map((day, index) => {
          const iso = isoDayOf(day);
          return (
            <StripDay
              key={iso}
              iso={iso}
              day={day}
              isToday={index === 0}
              entries={entries.filter(({ date }) => date === iso)}
              name={dayName(iso)}
              href={hrefFor(iso)}
            />
          );
        })}
      </ol>
    </div>
  );
}

/**
 * One day's cell. A day with entries holds a link that is at least 24px wide and as tall as the
 * cell, centred on it (WCAG 2.5.8): on a wide strip the cells are about 21px, and the link grows
 * past the visible cell into the gap so the look stays the design's. The strip is a row of 14
 * only where the cells are 24px apart or more (`332px` of width: 14 cells of 20px and 13 gaps
 * of 4px); in anything narrower it is two rows of seven, the week still starting on today.
 */
function StripDay({
  iso,
  day,
  isToday,
  entries,
  name,
  href,
}: {
  readonly iso: string;
  readonly day: CalendarDate;
  readonly isToday: boolean;
  readonly entries: readonly DayStripEntry[];
  readonly name: string;
  readonly href: string;
}) {
  const weekday = new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDay();
  const isWeekend = weekday === SATURDAY || weekday === SUNDAY;
  const inside = 'flex h-full flex-col items-center gap-1 pt-1.5';
  const marks = distinctMarks(entries);
  const content = (
    <>
      <span aria-hidden="true">{day.day}</span>
      <span aria-hidden="true" className="flex h-2 items-center gap-0.5">
        {marks.map(({ kind, module }) => (
          <EntryMark key={`${kind}-${module}`} kind={kind} module={module} />
        ))}
      </span>
    </>
  );
  return (
    <li
      data-day={iso}
      aria-current={isToday ? 'date' : undefined}
      className={cn(
        'relative h-10 min-w-0 rounded-lg text-[11px] leading-4 text-muted-foreground',
        isToday ? 'bg-primary-tint' : isWeekend ? 'bg-muted' : 'bg-paper-raised',
        entries.length > 0 && 'has-[a:hover]:bg-row-hover',
      )}
    >
      {entries.length === 0 ? (
        <div className={inside}>
          <span className="sr-only">{name}</span>
          {content}
        </div>
      ) : (
        <Link
          href={href}
          aria-label={`${name}: ${entries.map(({ label }) => label).join(', ')}`}
          className={cn(
            inside,
            'absolute inset-y-0 start-1/2 w-6 min-w-full -translate-x-1/2 rounded-lg rtl:translate-x-1/2',
          )}
        >
          {content}
        </Link>
      )}
    </li>
  );
}
