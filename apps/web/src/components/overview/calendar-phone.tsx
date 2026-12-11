import { addCalendarDays, isoDayOf, mondayIndexOf, weeksOfMonth } from '@omniva/domain-rules';
import type { CalendarDate, CalendarEntry, LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { useDayWording } from '@/components/ui/use-day-wording';
import { shownAreasOf, useAreaRecordCounts } from '@/components/app/nav-counts';
import { areaInk } from '@/lib/modules';
import { recordPath } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { useCalendarWords } from './use-calendar-words';

/**
 * The phone's area filter (Figma: 36px pills that scroll sideways). One area at a time; the
 * pressed pill has the teal wash and the print shadow, and `aria-pressed` says it in words.
 */
export function CalendarAreaPills({
  value,
  onChange,
}: {
  /** An area, or the empty string for all of them. */
  readonly value: LifeModule | '';
  readonly onChange: (module: LifeModule | '') => void;
}) {
  const t = useTranslations('calendar');
  const short = useTranslations('modulesShort');
  const areaCounts = useAreaRecordCounts();
  const choices: readonly { key: LifeModule | ''; label: string }[] = [
    { key: '', label: t('allAreas') },
    ...shownAreasOf(areaCounts).map((module) => ({ key: module, label: short(module) })),
  ];
  return (
    <div
      role="group"
      aria-label={t('filterModule')}
      className="-mb-1.5 flex gap-1.5 overflow-x-auto pe-1.5 pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {choices.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => {
            onChange(key);
          }}
          className={cn(
            'text-label min-h-11 shrink-0 rounded-full border-2 px-3 [min-height:36px] whitespace-nowrap',
            value === key
              ? 'border-outline bg-primary-tint text-primary-deep shadow-card'
              : 'border-border bg-card text-foreground',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * A week at a glance (Figma "Week strip"): each day of the month a 48 by 65 tile with its
 * weekday, its number and a dot in the area's ink when something is on it. The strip scrolls
 * sideways and rests on the selected day's week.
 */
export function CalendarWeekStrip({
  year,
  month,
  selected,
  entries,
  onSelect,
}: {
  readonly year: number;
  readonly month: number;
  readonly selected: CalendarDate;
  readonly entries: readonly CalendarEntry[];
  readonly onSelect: (day: CalendarDate) => void;
}) {
  const t = useTranslations('calendar.phone');
  const wording = useDayWording();
  const strip = useRef<HTMLOListElement>(null);
  const days = weeksOfMonth(year, month)
    .flat()
    .filter((day) => day.month === month);
  const selectedIso = isoDayOf(selected);

  useEffect(() => {
    const list = strip.current;
    if (list === null) return;
    const monday = isoDayOf(addCalendarDays(selected, -mondayIndexOf(selected)));
    const target =
      list.querySelector<HTMLElement>(`[data-day="${monday}"]`) ?? list.firstElementChild;
    if (target instanceof HTMLElement)
      list.scrollLeft = target.offsetLeft - (list.firstElementChild as HTMLElement).offsetLeft;
  }, [selected]);

  return (
    <ol
      ref={strip}
      aria-label={t('weekLabel', { month: wording.monthAndYear(year, month) })}
      className="relative flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {days.map((day) => {
        const iso = isoDayOf(day);
        const ofDay = entries.filter(({ date }) => date === iso);
        const first = ofDay[0];
        const isSelected = iso === selectedIso;
        return (
          <li key={iso} data-day={iso} className="w-[calc((100%-1.5rem)/7)] min-w-12 shrink-0">
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                onSelect(day);
              }}
              className={cn(
                'text-label flex h-[65px] w-full flex-col items-center justify-center gap-[3px] rounded-md border-2',
                isSelected
                  ? 'border-outline bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground',
              )}
            >
              <span
                className={cn(
                  'text-[10px] leading-[15px] font-normal',
                  !isSelected && 'text-muted-foreground',
                )}
              >
                {wording.shortWeekday(iso)}
              </span>
              <span>{day.day}</span>
              <span className="sr-only">{t('itemsAfterDay', { count: ofDay.length })}</span>
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full"
                style={{
                  background: first === undefined ? 'transparent' : areaInk(first.module, 'fill'),
                }}
              />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The list under the strip: the selected day and every later day of the month that has
 * something on it, each as a heading in words and a card per entry. An Event is a solid card
 * with a round marker; a Key date is dashed with a square one, and a screen reader hears the
 * kind in words. A selected day with nothing on it says so before the days that follow.
 */
export function CalendarPhoneList({
  selected,
  entries,
}: {
  readonly selected: CalendarDate;
  readonly entries: readonly CalendarEntry[];
}) {
  const t = useTranslations('calendar');
  const wording = useDayWording();
  const selectedIso = isoDayOf(selected);
  const days = [
    ...new Set([
      selectedIso,
      ...entries.map(({ date }) => date).filter((iso) => iso > selectedIso),
    ]),
  ].sort();
  return (
    <div className="grid gap-3.5" aria-live="polite">
      {days.map((iso) => {
        const ofDay = entries.filter(({ date }) => date === iso);
        return (
          <section key={iso} aria-label={wording.fullDay(iso)} className="grid gap-3.5">
            <h2 className="text-faint-foreground text-eyebrow font-extrabold tracking-[0.1em] uppercase">
              {wording.fullDay(iso)}
            </h2>
            {ofDay.length === 0 ? (
              <p className="text-body">{t('nothingToday')}</p>
            ) : (
              <ul className="grid gap-3.5">
                {ofDay.map((entry) => (
                  <PhoneEntry
                    key={`${entry.recordId}-${entry.fieldKey}-${entry.date}`}
                    entry={entry}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function PhoneEntry({ entry }: { readonly entry: CalendarEntry }) {
  const t = useTranslations('calendar');
  const words = useCalendarWords();
  const isEvent = entry.kind === 'event';
  return (
    <li data-kind={entry.kind}>
      <Link
        href={recordPath(entry.recordId)}
        className={cn(
          'border-outline shadow-row flex min-h-[66px] items-center gap-3 rounded-[14px] border-2 p-3',
          isEvent ? 'bg-card' : 'border-dashed',
        )}
        style={isEvent ? undefined : { background: areaInk(entry.module, 'tint') }}
      >
        <span
          aria-hidden="true"
          className={cn(
            'border-outline size-3 shrink-0 border-[1.5px]',
            isEvent ? 'rounded-full' : 'size-2.5 rotate-45 rounded-[2px]',
          )}
          style={{ background: areaInk(entry.module, 'fill') }}
        />
        <span className="grid min-w-0 gap-px">
          <span className="text-label">
            <span className="sr-only">{t(isEvent ? 'event' : 'keyDate')} </span>
            {words.title(entry)}
          </span>
          <span className="text-secondary text-muted-foreground">{words.listDetail(entry)}</span>
        </span>
      </Link>
    </li>
  );
}
