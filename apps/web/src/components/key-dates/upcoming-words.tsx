'use client';

import { distanceInWords } from '@omniva/domain-rules';
import { useTranslations } from 'next-intl';

/** How far off a date is, in words: "today", "in 3 days", "4 days ago", "about in 2 months". */
export function useUpcomingWords() {
  const t = useTranslations('keyDates.words');
  return (daysUntil: number, precision: 'exact' | 'month'): string => {
    const distance = distanceInWords(daysUntil);
    const words =
      distance.unit === 'today'
        ? t('today')
        : t(`${distance.direction}.${distance.unit}`, { count: distance.count });
    return precision === 'month' ? t('aboutThen', { words }) : words;
  };
}

/** How far off a date is, in words, as text in a line. */
export function UpcomingWords({
  daysUntil,
  precision,
}: {
  readonly daysUntil: number;
  readonly precision: 'exact' | 'month';
}) {
  return <>{useUpcomingWords()(daysUntil, precision)}</>;
}
