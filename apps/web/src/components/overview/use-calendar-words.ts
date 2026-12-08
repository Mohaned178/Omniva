import type { CalendarEntry } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useTidyMoneyFormat } from '@/components/costs/use-money-format';
import { useKeyDatePhrase } from '@/components/key-dates/use-key-date-phrase';
import { useDayWording } from '@/components/ui/use-day-wording';

/**
 * The calendar's words for an entry, shared by the month grid's tags, the day panel and the
 * phone list: its title ("Netflix renews"), the line under it, and when it is reminded and what
 * it is expected to cost (money is expected, never paid; ADR 0003).
 */
export function useCalendarWords() {
  const t = useTranslations('calendar');
  const areaNames = useTranslations('modulesShort');
  const format = useFormatter();
  const dates = useDayWording();
  const phrase = useKeyDatePhrase();
  const money = useTidyMoneyFormat();

  const timeOf = ({ startsAt, timeZone }: CalendarEntry): string | undefined =>
    startsAt === null || timeZone === null ? undefined : dates.time(startsAt, timeZone);

  const title = (entry: CalendarEntry): string =>
    entry.kind === 'event'
      ? entry.recordTitle
      : t('titleOfKeyDate', {
          title: entry.recordTitle,
          phrase: phrase(entry.typeKey, entry.fieldKey),
        });

  /** The short form a day's cell carries: an Event's time follows its title. */
  const tag = (entry: CalendarEntry): string => {
    const time = timeOf(entry);
    return entry.kind === 'event' && time !== undefined
      ? t('eventTag', { title: entry.recordTitle, time })
      : title(entry);
  };

  const monthOnly = (entry: CalendarEntry): string | undefined =>
    entry.precision === 'month'
      ? t('monthOnly', {
          month: format.dateTime(new Date(`${entry.date}T00:00:00Z`), {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          }),
        })
      : undefined;

  const reminder = ({ reminderDaysBefore }: CalendarEntry): string | undefined => {
    const days = reminderDaysBefore ?? [];
    const before = days.filter((count) => count > 0);
    if (days.length === 0) return undefined;
    if (before.length === 0) return t('reminderOnDay');
    return t('reminder', {
      count: before.length,
      days: format.list(before.map(String)),
      last: before.at(-1) ?? 0,
    });
  };

  const expected = ({ amount }: CalendarEntry): string | undefined =>
    amount === null || amount === undefined
      ? undefined
      : t('expected', { amount: money(amount.minorUnits, amount.currency) });

  const area = (entry: CalendarEntry): string => areaNames(entry.module);

  const present = (parts: readonly (string | undefined)[]): string =>
    parts.filter((part) => part !== undefined).join(' · ');

  return {
    title,
    tag,
    area,
    /** The day panel's line: "Documents · Reminder 30 days before, sent by email". */
    panelDetail: (entry: CalendarEntry): string =>
      present([area(entry), timeOf(entry), monthOnly(entry), reminder(entry), expected(entry)]),
    /** The phone list's line: the time, the amount expected, or that a reminder comes. */
    listDetail: (entry: CalendarEntry): string =>
      present(
        entry.kind === 'event'
          ? [timeOf(entry), monthOnly(entry), expected(entry)]
          : [
              monthOnly(entry),
              expected(entry),
              reminder(entry) === undefined ? undefined : t('reminderShort'),
            ],
      ) || area(entry),
  };
}
