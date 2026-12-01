import { useFormatter } from 'next-intl';

/** Writes a calendar date (`2027-03-15`) in the user's locale. */
export function useDayText() {
  const format = useFormatter();
  // A calendar date has no time zone (CODING_STANDARDS §6): shown as UTC, the same day everywhere.
  return (iso: string): string =>
    format.dateTime(new Date(`${iso}T00:00:00Z`), { dateStyle: 'medium', timeZone: 'UTC' });
}
