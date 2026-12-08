'use client';

import { isoDayOf, mondayIndexOf, weeksOfMonth } from '@omniva/domain-rules';
import type { CalendarDate } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { areaInk } from '@/lib/modules';
import { cn } from '@/lib/utils';
import type { DayStripEntry } from './day-strip';
import { distinctMarks, EntryMark } from './entry-mark';
import { useDayWording } from './use-day-wording';

/** Entries a day's cell names in full; a day with more says how many more there are. */
const CHIPS_PER_DAY = 2;
const DAYS_IN_WEEK = 7;
const SATURDAY_INDEX = 5;
/** Monday 7 December 2026: any Monday names the columns, and the heads only need the weekday. */
const A_MONDAY: CalendarDate = { year: 2026, month: 12, day: 7 };

/**
 * A month as a Monday-first grid (Figma "Month grid"). Every day is a button, named in words with
 * how many entries it holds ("Wednesday 9 December, 2 entries"); the entries are read from its
 * description, so the kind is never only a shape or a colour. Today is a teal circle, the
 * selected day has a teal ring, weekends are shaded and days of the next and previous month are
 * faint. On a wide screen an entry is a tag (a solid bar for an Event; a dashed tint tag with a
 * diamond for a Key date) in its area's ink; on a narrow one it shrinks to the same shapes the
 * 14-day strip uses. The arrow keys move between days, and only one day is in the tab order.
 *
 * "Today" and the selected day come from the caller (the workspace's time zone, CODING_STANDARDS
 * §6), never from this device's clock.
 */
export function MonthGrid({
  year,
  month,
  today,
  selected,
  entries,
  onSelect,
  className,
}: {
  readonly year: number;
  /** 1 to 12. */
  readonly month: number;
  readonly today: CalendarDate;
  readonly selected?: CalendarDate | undefined;
  readonly entries: readonly DayStripEntry[];
  readonly onSelect: (day: CalendarDate) => void;
  readonly className?: string;
}) {
  const t = useTranslations('monthGrid');
  const wording = useDayWording();
  const idPrefix = useId();
  const table = useRef<HTMLTableElement>(null);

  const weeks = weeksOfMonth(year, month);
  const days = weeks.flat();
  const isos = days.map(isoDayOf);
  const todayIso = isoDayOf(today);
  const selectedIso = selected === undefined ? undefined : isoDayOf(selected);
  const firstOfMonthIso = isoDayOf({ year, month, day: 1 });

  const [focusedIso, setFocusedIso] = useState<string | undefined>(undefined);
  const tabStop = [focusedIso, selectedIso, todayIso, firstOfMonthIso].find(
    (iso) => iso !== undefined && isos.includes(iso),
  );

  const entriesOn = (iso: string) => entries.filter(({ date }) => date === iso);

  function moveFocus(event: KeyboardEvent<HTMLTableElement>) {
    const current = (event.target as HTMLElement).closest<HTMLElement>('[data-day]')?.dataset.day;
    const from = current === undefined ? -1 : isos.indexOf(current);
    if (from === -1) return;
    const forwards = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
    const steps: Partial<Record<string, number>> = {
      ArrowRight: forwards,
      ArrowLeft: -forwards,
      ArrowDown: DAYS_IN_WEEK,
      ArrowUp: -DAYS_IN_WEEK,
      Home: -(from % DAYS_IN_WEEK),
      End: DAYS_IN_WEEK - 1 - (from % DAYS_IN_WEEK),
    };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const target = isos[Math.min(Math.max(from + step, 0), isos.length - 1)];
    if (target === undefined) return;
    setFocusedIso(target);
    table.current?.querySelector<HTMLElement>(`[data-day="${target}"]`)?.focus();
  }

  return (
    <div
      data-slot="month-grid"
      className={cn(
        'bg-card border-outline shadow-card w-full rounded-[22px] border-2 p-4',
        className,
      )}
    >
      <table
        ref={table}
        role="grid"
        onKeyDown={moveFocus}
        className="w-full table-fixed border-collapse"
      >
        <caption className="sr-only">{wording.monthAndYear(year, month)}</caption>
        <thead>
          <tr>
            {Array.from({ length: DAYS_IN_WEEK }, (_, column) => {
              const iso = isoDayOf({ ...A_MONDAY, day: A_MONDAY.day + column });
              return (
                <th
                  key={iso}
                  scope="col"
                  className="text-faint-foreground pb-2.5 text-center text-eyebrow leading-[13px] font-extrabold tracking-[0.1em] uppercase"
                >
                  <span aria-hidden="true">{wording.shortWeekday(iso)}</span>
                  <span className="sr-only">{wording.longWeekday(iso)}</span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={isoDayOf(week[0] ?? today)}>
              {week.map((day) => {
                const iso = isoDayOf(day);
                const ofDay = entriesOn(iso);
                return (
                  <DayCell
                    key={iso}
                    iso={iso}
                    day={day}
                    inMonth={day.month === month}
                    isWeekend={mondayIndexOf(day) >= SATURDAY_INDEX}
                    isToday={iso === todayIso}
                    isSelected={iso === selectedIso}
                    isTabStop={iso === tabStop}
                    entries={ofDay}
                    describedBy={`${idPrefix}-${iso}`}
                    name={t('dayName', { date: wording.fullDay(iso), count: ofDay.length })}
                    onSelect={() => {
                      setFocusedIso(iso);
                      onSelect(day);
                    }}
                  />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayCell({
  iso,
  day,
  inMonth,
  isWeekend,
  isToday,
  isSelected,
  isTabStop,
  entries,
  describedBy,
  name,
  onSelect,
}: {
  readonly iso: string;
  readonly day: CalendarDate;
  readonly inMonth: boolean;
  readonly isWeekend: boolean;
  readonly isToday: boolean;
  readonly isSelected: boolean;
  readonly isTabStop: boolean;
  readonly entries: readonly DayStripEntry[];
  readonly describedBy: string;
  readonly name: string;
  readonly onSelect: () => void;
}) {
  const t = useTranslations('monthGrid');
  const shown = entries.slice(0, CHIPS_PER_DAY);
  const hidden = entries.length - shown.length;
  return (
    <td className="border-border relative h-14 border p-0 align-top md:h-[104px]">
      <button
        type="button"
        data-day={iso}
        tabIndex={isTabStop ? 0 : -1}
        aria-label={name}
        aria-describedby={entries.length > 0 ? describedBy : undefined}
        aria-current={isToday ? 'date' : undefined}
        aria-pressed={isSelected}
        onClick={onSelect}
        className={cn(
          'absolute inset-0 flex min-h-11 flex-col items-start gap-1 p-1.5 text-start focus-visible:-outline-offset-3',
          isWeekend ? 'bg-paper-raised' : 'bg-card',
          'hover:bg-row-hover',
          isSelected && 'shadow-[inset_0_0_0_3px_var(--primary)]',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'text-label flex shrink-0 items-center justify-center',
            isToday
              ? 'bg-primary text-primary-foreground border-outline shadow-card size-[26px] rounded-full border-2'
              : inMonth
                ? 'text-foreground h-[18px]'
                : 'text-faint-foreground h-[18px]',
          )}
        >
          {day.day}
        </span>
        <span aria-hidden="true" className="flex h-2 items-center gap-0.5 md:hidden">
          {distinctMarks(entries).map(({ kind, module }) => (
            <EntryMark key={`${kind}-${module}`} kind={kind} module={module} />
          ))}
        </span>
      </button>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none relative hidden flex-col gap-1 px-1.5 md:flex',
          isToday ? 'pt-9' : 'pt-7',
        )}
      >
        {shown.map((entry) => (
          <Tag key={`${entry.kind}-${entry.label}`} entry={entry} />
        ))}
        {hidden > 0 ? (
          <span className="text-muted-foreground text-eyebrow font-normal tracking-normal leading-4">
            {t('more', { count: hidden })}
          </span>
        ) : null}
      </span>
      {entries.length > 0 ? (
        <span id={describedBy} className="sr-only">
          {entries
            .map(({ kind, label }) => t('entryWords', { kind: t(`kind.${kind}`), label }))
            .join('. ')}
          {hidden > 0 ? `. ${t('moreWords', { count: hidden })}` : ''}
        </span>
      ) : null}
    </td>
  );
}

/** A day's entry as a tag in its area's ink: solid for an Event, dashed tint with a diamond for a Key date. */
function Tag({ entry: { kind, module, label } }: { readonly entry: DayStripEntry }) {
  if (kind === 'event') {
    return (
      <span
        data-entry="event"
        className="text-primary-foreground block max-w-full truncate rounded-[6px] px-1.5 py-[3px] text-eyebrow font-normal tracking-normal leading-4"
        style={{ background: areaInk(module, 'deep') }}
      >
        {label}
      </span>
    );
  }
  return (
    <span
      data-entry="keyDate"
      className="flex max-w-full items-center gap-1 rounded-[6px] border-[1.5px] border-dashed px-1.5 py-[3.5px] text-eyebrow font-normal tracking-normal leading-4"
      style={{
        background: areaInk(module, 'tint'),
        borderColor: areaInk(module, 'deep'),
        color: areaInk(module, 'deep'),
      }}
    >
      <svg width="8" height="8" viewBox="0 0 8 8" focusable="false" className="shrink-0">
        <polygon points="4,0 8,4 4,8 0,4" fill="currentColor" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  );
}
