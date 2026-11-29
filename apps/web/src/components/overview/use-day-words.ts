import { useFormatter } from 'next-intl';

/**
 * Key dates are calendar days with no time zone (CODING_STANDARDS §6), so a day is worded as
 * the same day wherever the user is, by reading it as UTC.
 */
export function useDayWords() {
  const format = useFormatter();
  const asDay = (iso: string): Date => new Date(`${iso}T00:00:00Z`);
  return {
    long: (iso: string): string =>
      format.dateTime(asDay(iso), { dateStyle: 'medium', timeZone: 'UTC' }),
    heading: (iso: string): string =>
      format.dateTime(asDay(iso), { dateStyle: 'full', timeZone: 'UTC' }),
    month: (iso: string): string =>
      format.dateTime(asDay(iso), { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
}
