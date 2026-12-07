import { addCalendarDays, isoDayOf } from '@omniva/domain-rules';
import type { CalendarDate, LifeModule } from '@omniva/schemas';
import Link from 'next/link';
import { cn } from '@/lib/utils';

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
/** Two kinds of mark fit a day's cell; a day with more shows the first two. */
const MARKS_PER_DAY = 2;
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
  today,
  days = DEFAULT_DAYS,
  entries,
  label,
  dayName,
  hrefFor,
  className,
}: {
  readonly start: CalendarDate;
  /** Today, when the strip shows it: that cell is tinted and marked `aria-current="date"`. */
  readonly today?: CalendarDate;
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
    <ol aria-label={label} data-slot="day-strip" className={cn('flex gap-1', className)}>
      {cells.map((day) => {
        const iso = isoDayOf(day);
        const ofDay = entries.filter(({ date }) => date === iso);
        const isToday = today !== undefined && iso === isoDayOf(today);
        return (
          <li key={iso} aria-current={isToday ? 'date' : undefined} className="min-w-0 flex-1">
            <StripDay
              iso={iso}
              day={day}
              isToday={isToday}
              entries={ofDay}
              name={dayName(iso)}
              href={hrefFor(iso)}
            />
          </li>
        );
      })}
    </ol>
  );
}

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
  const cell = cn(
    'flex h-10 flex-col items-center gap-1 rounded-lg pt-1.5 text-[11px] leading-4 text-muted-foreground',
    isToday ? 'bg-primary-tint' : isWeekend ? 'bg-muted' : 'bg-paper-raised',
  );
  const marks = distinctMarks(entries);
  const content = (
    <>
      <span aria-hidden="true">{day.day}</span>
      <span aria-hidden="true" className="flex h-2 items-center gap-0.5">
        {marks.map(({ kind, module }) => (
          <Mark key={`${kind}-${module}`} kind={kind} module={module} />
        ))}
      </span>
    </>
  );
  if (entries.length === 0) {
    return (
      <div data-day={iso} className={cell}>
        <span className="sr-only">{name}</span>
        {content}
      </div>
    );
  }
  return (
    <Link
      data-day={iso}
      href={href}
      aria-label={`${name}: ${entries.map(({ label }) => label).join(', ')}`}
      className={cn(cell, 'hover:bg-row-hover')}
    >
      {content}
    </Link>
  );
}

function distinctMarks(entries: readonly DayStripEntry[]): readonly DayStripEntry[] {
  return entries
    .filter(
      (entry, index) =>
        entries.findIndex(({ kind, module }) => kind === entry.kind && module === entry.module) ===
        index,
    )
    .slice(0, MARKS_PER_DAY);
}

/** 8px mark: a circle for an Event, a diamond for a Key date, filled in the area's ink. */
function Mark({ kind, module }: Pick<DayStripEntry, 'kind' | 'module'>) {
  const common = { fill: `var(--area-${module})`, stroke: 'var(--outline)', strokeWidth: 1 };
  return (
    <svg width="8" height="8" viewBox="0 0 8 8" focusable="false" data-mark={kind}>
      {kind === 'event' ? (
        <circle cx="4" cy="4" r="3.5" {...common} />
      ) : (
        <polygon points="4,0.5 7.5,4 4,7.5 0.5,4" {...common} />
      )}
    </svg>
  );
}
