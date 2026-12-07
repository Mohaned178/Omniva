'use client';

import { addCalendarDays, isoDayOf } from '@omniva/domain-rules';
import type { CalendarEntry, OverviewKeyDateItem } from '@omniva/schemas';
import { Calendar } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useKeyDatePhrase } from '@/components/key-dates/use-key-date-phrase';
import { DayStrip, type DayStripEntry } from '@/components/ui/day-strip';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { CALENDAR_PATH, recordPath } from '@/lib/routes';
import { useOverview } from './overview-queries';
import { useOverviewCalendar } from './use-overview-calendar';
import { useOverviewDates } from './use-overview-dates';
import { useWorkspaceToday } from './use-workspace-today';

const STRIP_DAYS = 14;
/** The entries listed under the strip. */
const ENTRIES_LISTED = 4;

/** Where a day of the strip leads: the Calendar, on that day. */
const calendarDayPath = (isoDate: string): string => `${CALENDAR_PATH}?day=${isoDate}`;

/** Entries on a day, not in a month: one known only to its month is not on any day of the strip. */
function isOnADay({ precision }: CalendarEntry): boolean {
  return precision === 'exact';
}

/**
 * "Next 14 days" (frontend plan §4): the strip, and under it the next entries in words, each
 * with its amount when it is money expected. It shares the page's one calendar request.
 */
export function NextDays() {
  const t = useTranslations('overview.nextDays');
  const workspaceToday = useWorkspaceToday();
  const calendar = useOverviewCalendar();
  const overview = useOverview();
  const dates = useOverviewDates(workspaceToday.today);
  const phrase = useKeyDatePhrase();
  const money = useTidyMoneyFormat();
  const expected = useTranslations('overview.comingUp');
  const { today } = workspaceToday;

  const amounts = new Map(
    (overview.data?.attention.upcoming ?? []).flatMap((item: OverviewKeyDateItem) =>
      item.amount === null
        ? []
        : [[`${item.recordId}|${item.fieldKey}|${item.date}`, item.amount] as const],
    ),
  );

  function labelOf(entry: CalendarEntry): string {
    if (entry.kind === 'event') {
      return entry.startsAt === null || entry.timeZone === null
        ? entry.recordTitle
        : t('eventAt', {
            title: entry.recordTitle,
            time: dates.time(entry.startsAt, entry.timeZone),
          });
    }
    const text = t('keyDate', {
      title: entry.recordTitle,
      phrase: phrase(entry.typeKey, entry.fieldKey),
    });
    const amount = amounts.get(`${entry.recordId}|${entry.fieldKey}|${entry.date}`);
    return amount === undefined
      ? text
      : t('withAmount', {
          text,
          expected: expected('expected', { amount: money(amount.minorUnits, amount.currency) }),
        });
  }

  const entries = (calendar.data?.entries ?? []).filter(isOnADay);
  const stripEntries: readonly DayStripEntry[] = entries.map((entry) => ({
    date: entry.date,
    kind: entry.kind,
    module: entry.module,
    label: labelOf(entry),
  }));
  const lastStripDay = isoDayOf(addCalendarDays(today, STRIP_DAYS - 1));
  const listed = entries.filter(({ date }) => date <= lastStripDay).slice(0, ENTRIES_LISTED);

  return (
    <SectionCard
      title={t('heading')}
      icon={Calendar}
      className="gap-3.5"
      action={
        <Link
          href={CALENDAR_PATH}
          className="text-primary-text font-bold underline underline-offset-2"
        >
          {t('openCalendar')}
        </Link>
      }
    >
      {calendar.data === undefined ? (
        <QueryStatus isError={calendar.isError} shape="lines" />
      ) : (
        <>
          <DayStrip
            start={today}
            today={today}
            days={STRIP_DAYS}
            entries={stripEntries}
            label={t('stripLabel')}
            dayName={dates.fullDay}
            hrefFor={calendarDayPath}
          />
          {listed.length === 0 ? (
            <p className="text-muted-foreground">{t('empty')}</p>
          ) : (
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-3.5">
              {listed.map((entry) => (
                <li key={`${entry.recordId}-${entry.fieldKey}-${entry.date}`}>
                  <Link
                    href={recordPath(entry.recordId)}
                    className="flex gap-3 py-px hover:underline"
                  >
                    <span className="text-label w-14 shrink-0">
                      {dates.weekdayAndDay(entry.date)}
                    </span>
                    <span className="text-body text-muted-foreground min-w-0">
                      {labelOf(entry)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </SectionCard>
  );
}
