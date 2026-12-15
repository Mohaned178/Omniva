import {
  daysUntil,
  distanceInWords,
  isoDayOf,
  keyDateValueOf,
  parseDateValue,
  parseTimedValue,
} from '@omniva/domain-rules';
import type { DateValue } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';
import { useDayWording } from '@/components/ui/use-day-wording';

/**
 * Says a Key date in plain words (spec D46): "in 3 days", "7 months ago", "sometime in March
 * 2027". Today is the day in the workspace's time zone, the UTC day until one is chosen.
 */
export function useKeyDateWords() {
  const t = useTranslations('keyDates.words');
  const monthName = useMonthName();
  const { today } = useWorkspaceToday();

  function wordsFor(value: DateValue): string {
    switch (value.precision) {
      case 'missing':
        return t('missing');
      case 'month':
        return t('monthOnly', { month: monthName(value.year, value.month) });
      case 'exact': {
        const distance = distanceInWords(daysUntil(today, value) ?? 0);
        if (distance.unit === 'today') return t('today');
        return t(`${distance.direction}.${distance.unit}`, { count: distance.count });
      }
      default: {
        const unknownPrecision: never = value;
        return String(unknownPrecision);
      }
    }
  }

  /** The date in plain words, or nothing when the text is no date (yet). */
  return (text: string): string | undefined => {
    const value = keyDateValueOf(text);
    return value ? wordsFor(value) : undefined;
  };
}

/** Shows a date as the user gave it, in the app's format: "30 Jun 2027", "Mar 2027". */
export function useKeyDateText() {
  const t = useTranslations('keyDates.words');
  const dates = useDayWording();
  return (text: string): string => {
    const timed = parseTimedValue(text);
    // A Timed Event keeps its own time zone (GLOSSARY.md, Timed Event), so it is shown in it.
    if (timed !== undefined) {
      return `${dates.instant(timed.instant, timed.timeZone)} ${dates.zoneName(timed.instant, timed.timeZone)}`;
    }
    const value = parseDateValue(text);
    if (!value) return text;
    switch (value.precision) {
      case 'missing':
        return t('missing');
      case 'month':
        return dates.month(monthIso(value.year, value.month));
      case 'exact': {
        // A calendar date has no time zone (CODING_STANDARDS §6): shown as UTC, so it is the
        // same day everywhere.
        return dates.dated(isoDayOf(value.date));
      }
      default: {
        const unknownPrecision: never = value;
        return String(unknownPrecision);
      }
    }
  };
}

function useMonthName() {
  const dates = useDayWording();
  return (year: number, month: number): string => dates.month(monthIso(year, month));
}

/** The first day of a month, which is how a month is handed to the day wording. */
function monthIso(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
}
