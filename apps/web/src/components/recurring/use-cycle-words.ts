import type { RecurringItem } from '@omniva/schemas';
import { useTranslations } from 'next-intl';

/** How a commitment's cycle reads in words: "every month", "every 3 months", "every year". */
export function useCycleWords() {
  const t = useTranslations('recurring.cycle');
  return ({ frequency, interval }: NonNullable<RecurringItem['cycle']>): string =>
    t('words', { frequency, interval });
}
