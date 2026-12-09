import { calendarDateIn, howLongAgo, isoDayOf } from '@omniva/domain-rules';
import { useLocale, useTranslations } from 'next-intl';
import { useDayWording } from './use-day-wording';

/**
 * When something happened, in words that fit how long ago it was: "Just now", "2 hours ago",
 * "Yesterday", "4 Jan". The kind of words follows `howLongAgo`; the language comes from the
 * locale. A sentence starts with a capital, so the first letter is raised where the language has
 * capitals.
 */
export function useWhenWords(now: Date, timeZone: string): (instant: string) => string {
  const t = useTranslations('whenWords');
  const locale = useLocale();
  const dates = useDayWording(calendarDateIn(now, timeZone));
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  const capitalised = (text: string): string =>
    text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  return (instant) => {
    const then = new Date(instant);
    const ago = howLongAgo(then, now, timeZone);
    if (ago.unit === 'now') return t('justNow');
    if (ago.unit === 'date') return dates.short(isoDayOf(calendarDateIn(then, timeZone)));
    return capitalised(relative.format(-ago.amount, ago.unit));
  };
}
