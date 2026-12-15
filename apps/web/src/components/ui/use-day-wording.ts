import type { CalendarDate } from '@omniva/schemas';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

/** The parts of a day a phrase words: which of weekday, day and month, and how long. */
interface PartOptions {
  weekday?: 'long' | 'short';
  day?: 'numeric';
  month?: 'long' | 'short';
}

/**
 * Calendar days in words, for the month grid, the 14-day strip and the Overview: "Wednesday 9
 * December", "14 Dec", "Tue 8". The order of the parts is a message (`dayWording`), not code, so a
 * language that puts the month first can say so. A day has no time zone, so it is read as UTC
 * (CODING_STANDARDS section 6); only an instant is shown in a given zone. Pass `today` where a day
 * in another year should say its year ("14 Dec 2027").
 */
export function useDayWording(today?: CalendarDate) {
  const t = useTranslations('dayWording');
  const format = useFormatter();
  const locale = useLocale();
  const asDay = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
  const part = (day: Date, options: PartOptions): string =>
    format.dateTime(day, { ...options, timeZone: 'UTC' });
  const yearOf = (iso: string): number => Number(iso.slice(0, 4));
  const withYear = (iso: string, date: string): string =>
    today === undefined || yearOf(iso) === today.year
      ? date
      : t('withYear', { date, year: yearOf(iso) });
  const instantIn = (instant: Date | string, timeZone: string): string => {
    const at = new Date(instant);
    const date = t('short', {
      day: format.dateTime(at, { day: 'numeric', timeZone }),
      month: format.dateTime(at, { month: 'short', timeZone }),
    });
    return t('instant', {
      date: t('withYear', { date, year: format.dateTime(at, { year: 'numeric', timeZone }) }),
      time: format.dateTime(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }),
    });
  };
  return {
    /** "Wednesday 9 December", for a screen reader. */
    fullDay: (iso: string): string => {
      const day = asDay(iso);
      return t('fullDay', {
        weekday: part(day, { weekday: 'long' }),
        day: part(day, { day: 'numeric' }),
        month: part(day, { month: 'long' }),
      });
    },
    /** "Mon", the short weekday for a column head. */
    shortWeekday: (iso: string): string => part(asDay(iso), { weekday: 'short' }),
    /** "Monday". */
    longWeekday: (iso: string): string => part(asDay(iso), { weekday: 'long' }),
    /** "December 2026", for a month's name. */
    monthAndYear: (year: number, month: number): string =>
      format.dateTime(new Date(Date.UTC(year, month - 1, 1)), {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
    /** "Sunday 6 December", for the instant in the zone it is read in. */
    dateLine: (instant: Date, timeZone: string): string =>
      t('fullDay', {
        weekday: format.dateTime(instant, { weekday: 'long', timeZone }),
        day: format.dateTime(instant, { day: 'numeric', timeZone }),
        month: format.dateTime(instant, { month: 'long', timeZone }),
      }),
    /** "14 Dec", with the year when it is not this one: "14 Dec 2027". */
    short: (iso: string): string => {
      const day = asDay(iso);
      return withYear(
        iso,
        t('short', { day: part(day, { day: 'numeric' }), month: part(day, { month: 'short' }) }),
      );
    },
    /** "3 Jan 2027": always with its year, for a date a page is about. */
    dated: (iso: string): string => {
      const day = asDay(iso);
      return t('withYear', {
        date: t('short', {
          day: part(day, { day: 'numeric' }),
          month: part(day, { month: 'short' }),
        }),
        year: yearOf(iso),
      });
    },
    /** "Fri 14 Mar", or "Tue 18 March 2027": a day with its weekday, and its year when asked. */
    withWeekday: (
      iso: string,
      { month = 'short', hasYear = false }: { month?: 'long' | 'short'; hasYear?: boolean } = {},
    ): string => {
      const day = asDay(iso);
      const date = t('fullDay', {
        weekday: part(day, { weekday: 'short' }),
        day: part(day, { day: 'numeric' }),
        month: part(day, { month }),
      });
      return hasYear ? t('withYear', { date, year: yearOf(iso) }) : date;
    },
    /** "Fri 14 Mar", for the instant in the zone it is read in. */
    shortDateLine: (instant: Date, timeZone: string): string =>
      t('fullDay', {
        weekday: format.dateTime(instant, { weekday: 'short', timeZone }),
        day: format.dateTime(instant, { day: 'numeric', timeZone }),
        month: format.dateTime(instant, { month: 'short', timeZone }),
      }),
    /** "9 December", for a sentence. */
    long: (iso: string): string => {
      const day = asDay(iso);
      return withYear(
        iso,
        t('long', { day: part(day, { day: 'numeric' }), month: part(day, { month: 'long' }) }),
      );
    },
    /** "Mar 2027", for a date known only to the month. */
    month: (iso: string): string =>
      t('monthOnly', { month: part(asDay(iso), { month: 'short' }), year: yearOf(iso) }),
    /** "Tue 8". */
    weekdayAndDay: (iso: string): string => {
      const day = asDay(iso);
      return t('weekdayAndDay', {
        weekday: part(day, { weekday: 'short' }),
        day: part(day, { day: 'numeric' }),
      });
    },
    /** "23 Dec 2026, 23:51": an instant, always with its year, in the zone it is read in. */
    instant: instantIn,
    /** "23 Dec 2026, 23:51 (Africa/Cairo)": an instant that names the zone it is read in. */
    instantInZone: (instant: Date | string, timeZone: string): string =>
      t('instantInZone', { instant: instantIn(instant, timeZone), zone: timeZone }),
    /** "3 Jan 2027": the calendar day an instant falls on in the zone it is read in. */
    dayOf: (instant: Date | string, timeZone: string): string => {
      const at = new Date(instant);
      return t('withYear', {
        date: t('short', {
          day: format.dateTime(at, { day: 'numeric', timeZone }),
          month: format.dateTime(at, { month: 'short', timeZone }),
        }),
        year: format.dateTime(at, { year: 'numeric', timeZone }),
      });
    },
    /** "GMT+1": the short name of a zone at an instant, for a time that keeps its own zone. */
    zoneName: (instant: Date | string, timeZone: string): string =>
      new Intl.DateTimeFormat(locale, { timeZoneName: 'short', timeZone })
        .formatToParts(new Date(instant))
        .find(({ type }) => type === 'timeZoneName')?.value ?? timeZone,
    /** "10:30", the start of a timed Event in the zone it keeps. */
    time: (instant: string, timeZone: string): string =>
      format.dateTime(new Date(instant), {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone,
      }),
  };
}
