'use client';

import {
  addCalendarDays,
  addCalendarMonths,
  dayOfIso,
  defaultDayOfMonth,
  isoDayOf,
} from '@omniva/domain-rules';
import type { CalendarDate, CalendarEntry, LifeModule } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { AddMenu } from '@/components/app/add-menu';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FilterSelect } from '@/components/ui/filter-select';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { MonthGrid } from '@/components/ui/month-grid';
import { QueryStatus } from '@/components/ui/query-status';
import { useDayWording } from '@/components/ui/use-day-wording';
import { CALENDAR_FEED_PATH } from '@/lib/routes';
import { useMediaQuery } from '@/components/ui/use-media-query';
import { shownAreasOf, useAreaRecordCounts } from '@/components/app/nav-counts';
import { CalendarDayPanel } from './calendar-day-panel';
import { CalendarKey } from './calendar-key';
import { CalendarAreaPills, CalendarPhoneList, CalendarWeekStrip } from './calendar-phone';
import { useCalendar } from './overview-queries';
import { useCalendarWords } from './use-calendar-words';
import { useWorkspaceToday } from './use-workspace-today';

const ALL = '';
type KindFilter = typeof ALL | CalendarEntry['kind'];
const DESKTOP_QUERY = '(min-width: 768px)';

interface Month {
  readonly year: number;
  readonly month: number;
}

/**
 * The calendar (spec I126; Figma "Calendar"): Events and Key dates of one month. A wide screen
 * has the month grid with the selected day's panel beside it and a one-line key under it; a
 * phone has a strip of the month's days and a list from the selected day on. "Today" is the
 * day it is in the workspace's time zone, never the device's. `initialDay` is a day the page
 * was opened on, from the Overview's strip (`?day=2026-12-09`).
 */
export function CalendarPage({ initialDay }: { readonly initialDay?: string | undefined }) {
  const t = useTranslations('calendar');
  const modules = useTranslations('modules');
  const wording = useTypeWording();
  const dates = useDayWording();
  const format = useFormatter();
  const types = useTypes();
  const { isReady, today } = useWorkspaceToday();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const [monthShown, setMonthShown] = useState<Month | undefined>(undefined);
  const [picked, setPicked] = useState<CalendarDate | undefined>(
    initialDay === undefined ? undefined : dayOfIso(initialDay),
  );
  const [module, setModule] = useState<LifeModule | typeof ALL>(ALL);
  const [kind, setKind] = useState<KindFilter>(ALL);
  const [typeKey, setTypeKey] = useState(ALL);

  const shown: Month = monthShown ?? picked ?? today;
  const firstDay = { ...shown, day: 1 };
  const calendar = useCalendar(
    {
      from: isoDayOf(firstDay),
      to: isoDayOf(addCalendarDays(addCalendarMonths(firstDay, 1), -1)),
      ...(module !== ALL && { module }),
      ...(typeKey !== ALL && { typeKey }),
    },
    { isEnabled: isReady },
  );
  const entries = (calendar.data?.entries ?? []).filter(
    (entry) => kind === ALL || entry.kind === kind,
  );
  const selected =
    picked ??
    defaultDayOfMonth(
      shown,
      today,
      entries.map(({ date }) => date),
    );
  const selectedIso = isoDayOf(selected);
  const typeChoices = (types.data ?? []).filter(
    ({ homeModule }) => module === ALL || homeModule === module,
  );

  function move(by: number): void {
    const { year, month } = addCalendarMonths(firstDay, by);
    setMonthShown({ year, month });
    setPicked(undefined);
  }

  function select(day: CalendarDate): void {
    setMonthShown({ year: day.year, month: day.month });
    setPicked(day);
  }

  function chooseModule(next: LifeModule | typeof ALL): void {
    setModule(next);
    setTypeKey(ALL);
  }

  const shownAreas = shownAreasOf(useAreaRecordCounts());
  const words = useCalendarWords();
  const stripEntries = entries.map((entry) => ({
    date: entry.date,
    kind: entry.kind,
    module: entry.module,
    label: words.tag(entry),
  }));
  const kinds = kind === ALL ? t('allKinds') : t(kind === 'event' ? 'onlyEvents' : 'onlyKeyDates');
  const monthName = dates.monthAndYear(shown.year, shown.month);
  const monthOnly = format.dateTime(new Date(Date.UTC(shown.year, shown.month - 1, 1)), {
    month: 'long',
    timeZone: 'UTC',
  });
  const yearIsShown = shown.year !== today.year;

  const moduleSelect = (
    <FilterSelect
      label={t('filterModule')}
      value={module}
      onChange={(value) => {
        chooseModule(value as LifeModule | typeof ALL);
      }}
      options={[
        { value: ALL, label: t('allAreas') },
        ...shownAreas.map((choice) => ({ value: choice, label: modules(choice) })),
      ]}
    />
  );
  const otherSelects = (
    <>
      <FilterSelect
        label={t('filterKind')}
        value={kind}
        onChange={(value) => {
          setKind(value as KindFilter);
        }}
        options={[
          { value: ALL, label: t('allKinds') },
          { value: 'event', label: t('onlyEvents') },
          { value: 'keyDate', label: t('onlyKeyDates') },
        ]}
      />
      <FilterSelect
        label={t('filterType')}
        value={typeKey}
        onChange={setTypeKey}
        options={[
          { value: ALL, label: t('allTypes') },
          ...typeChoices.map(({ key }) => ({ value: key, label: wording.typeName(key) })),
        ]}
      />
    </>
  );

  return (
    <div data-slot="calendar" className="grid gap-3.5 md:gap-7">
      <header
        data-slot="page-header"
        className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4"
      >
        <div className="grid min-w-0 gap-2">
          <p className="text-primary-text text-eyebrow font-extrabold tracking-[0.1em] uppercase max-md:hidden">
            {t('eyebrow', {
              kinds,
              area: module === ALL ? t('allAreasLine') : modules(module),
            })}
          </p>
          <FocusedHeading className="text-[30px] leading-[1.05] tracking-[-0.03em] md:text-[44px] md:leading-[1.05]">
            {monthOnly}
            <span className={yearIsShown ? '' : 'max-md:sr-only'}> {shown.year}</span>
          </FocusedHeading>
          <p aria-live="polite" className="sr-only">
            {monthName}
          </p>
        </div>
        <div className="flex items-center gap-2 md:gap-2.5">
          <Button
            variant="outline"
            aria-label={t('previous')}
            className="max-md:min-h-11 max-md:px-3.5"
            onClick={() => {
              move(-1);
            }}
          >
            <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
              ‹
            </span>
          </Button>
          <Button
            variant="outline"
            className="max-md:min-h-11 max-md:px-3.5"
            onClick={() => {
              setMonthShown({ year: today.year, month: today.month });
              setPicked(today);
            }}
          >
            {t('today')}
          </Button>
          <Button
            variant="outline"
            aria-label={t('next')}
            className="max-md:min-h-11 max-md:px-3.5"
            onClick={() => {
              move(1);
            }}
          >
            <span aria-hidden="true" className="inline-block rtl:-scale-x-100">
              ›
            </span>
          </Button>
          <AddMenu align="end">
            <Button className="max-md:hidden">{t('add')}</Button>
          </AddMenu>
        </div>
      </header>
      <p className="text-secondary">
        <Link
          href={CALENDAR_FEED_PATH}
          className="text-primary-text inline-flex min-h-11 items-center underline underline-offset-2"
        >
          {t('feedLink')}
        </Link>
      </p>

      {isDesktop === undefined ? null : isDesktop ? (
        <>
          <div role="group" aria-label={t('filtersLabel')} className="flex flex-wrap gap-2">
            {moduleSelect}
            {otherSelects}
          </div>
          {calendar.data === undefined ? (
            <QueryStatus isError={calendar.isError} />
          ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div className="grid min-w-0 gap-6">
                <MonthGrid
                  year={shown.year}
                  month={shown.month}
                  today={today}
                  selected={selected}
                  entries={stripEntries}
                  onSelect={select}
                />
                <CalendarKey />
                {entries.length === 0 ? (
                  <p className="text-muted-foreground">{t('empty')}</p>
                ) : null}
              </div>
              <CalendarDayPanel
                day={selected}
                entries={entries.filter(({ date }) => date === selectedIso)}
              />
            </div>
          )}
        </>
      ) : (
        <>
          <CalendarWeekStrip
            year={shown.year}
            month={shown.month}
            selected={selected}
            entries={entries}
            onSelect={select}
          />
          <CalendarAreaPills value={module} onChange={chooseModule} />
          <div role="group" aria-label={t('filtersLabel')} className="flex flex-wrap gap-2">
            {otherSelects}
          </div>
          {calendar.data === undefined ? (
            <QueryStatus isError={calendar.isError} />
          ) : (
            <>
              <CalendarPhoneList selected={selected} entries={entries} />
              {entries.length === 0 ? <p className="text-muted-foreground">{t('empty')}</p> : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
