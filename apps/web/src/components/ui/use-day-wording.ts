import { useFormatter, useTranslations } from 'next-intl';

/**
 * A calendar day in words, for the month grid and the 14-day strip. A day has no time zone, so
 * it is read as UTC (CODING_STANDARDS §6). The order of the parts is a message, not code.
 */
export function useDayWording() {
  const t = useTranslations('dayWording');
  const format = useFormatter();
  const asDay = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
  return {
    /** "Wednesday 9 December", for a screen reader. */
    fullDay: (iso: string): string => {
      const day = asDay(iso);
      return t('fullDay', {
        weekday: format.dateTime(day, { weekday: 'long', timeZone: 'UTC' }),
        day: format.dateTime(day, { day: 'numeric', timeZone: 'UTC' }),
        month: format.dateTime(day, { month: 'long', timeZone: 'UTC' }),
      });
    },
    /** "Mon", the short weekday for a column head. */
    shortWeekday: (iso: string): string =>
      format.dateTime(asDay(iso), { weekday: 'short', timeZone: 'UTC' }),
    /** "Monday". */
    longWeekday: (iso: string): string =>
      format.dateTime(asDay(iso), { weekday: 'long', timeZone: 'UTC' }),
    /** "December 2026", for a month's name. */
    monthAndYear: (year: number, month: number): string =>
      format.dateTime(new Date(Date.UTC(year, month - 1, 1)), {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }),
  };
}
