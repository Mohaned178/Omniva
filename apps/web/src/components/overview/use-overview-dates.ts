import type { CalendarDate } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';

/** The parts of a day the Overview words: which of weekday, day and month, and how long. */
interface PartOptions {
  weekday?: 'long' | 'short';
  day?: 'numeric';
  month?: 'long' | 'short';
}

/**
 * Dates as the Overview words them: "Sunday 6 December", "14 Dec", "Tue 8". The order of the
 * parts is a message (`overview.dates`), not code, so a language that puts the month first can say
 * so. A Key date is a calendar day with no time zone, so it is read as UTC (CODING_STANDARDS §6);
 * only the date line is an instant, shown in the workspace's time zone.
 */
export function useOverviewDates(today: CalendarDate) {
  const t = useTranslations('overview.dates');
  const format = useFormatter();
  const asDay = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
  const part = (day: Date, options: PartOptions): string =>
    format.dateTime(day, { ...options, timeZone: 'UTC' });
  const yearOf = (iso: string): number => Number(iso.slice(0, 4));

  return {
    /** "Sunday 6 December", for the instant in the zone it is read in. */
    dateLine: (instant: Date, timeZone: string): string =>
      t('line', {
        weekday: format.dateTime(instant, { weekday: 'long', timeZone }),
        day: format.dateTime(instant, { day: 'numeric', timeZone }),
        month: format.dateTime(instant, { month: 'long', timeZone }),
      }),
    /** "14 Dec", with the year when it is not this one: "14 Dec 2027". */
    short: (iso: string): string => {
      const day = asDay(iso);
      const date = t('short', {
        day: part(day, { day: 'numeric' }),
        month: part(day, { month: 'short' }),
      });
      return yearOf(iso) === today.year ? date : t('withYear', { date, year: yearOf(iso) });
    },
    /** "9 December", for a sentence. */
    long: (iso: string): string => {
      const day = asDay(iso);
      const date = t('long', {
        day: part(day, { day: 'numeric' }),
        month: part(day, { month: 'long' }),
      });
      return yearOf(iso) === today.year ? date : t('withYear', { date, year: yearOf(iso) });
    },
    /** "Mar 2027", for a date known only to the month. */
    month: (iso: string): string =>
      t('monthOnly', {
        month: part(asDay(iso), { month: 'short' }),
        year: yearOf(iso),
      }),
    /** "Tue 8". */
    weekdayAndDay: (iso: string): string => {
      const day = asDay(iso);
      return t('weekdayAndDay', {
        weekday: part(day, { weekday: 'short' }),
        day: part(day, { day: 'numeric' }),
      });
    },
    /** "Wednesday 9 December", for a screen reader. */
    fullDay: (iso: string): string => {
      const day = asDay(iso);
      return t('fullDay', {
        weekday: part(day, { weekday: 'long' }),
        day: part(day, { day: 'numeric' }),
        month: part(day, { month: 'long' }),
      });
    },
    /** "10:30", the start of a timed Event in the zone it keeps. */
    time: (instant: string, timeZone: string): string =>
      format.dateTime(new Date(instant), {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone,
      }),
  };
}
