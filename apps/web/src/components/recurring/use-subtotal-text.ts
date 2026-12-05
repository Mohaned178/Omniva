import type { MoneyAmount, RecurringView } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useMoneyFormat } from '@/components/costs/use-money-format';

/** A total in the main currency, and what could not be put into it. */
type Subtotal = RecurringView['monthly'];

/**
 * Says a subtotal as honestly as the figures allow: approximate when anything was converted,
 * and never as the whole when an amount had no rate to be counted in (CODING_STANDARDS §6).
 */
export function useSubtotalText() {
  const t = useTranslations('recurring.totals');
  const money = useMoneyFormat();
  const text = ({ minorUnits, currency }: MoneyAmount) => money(minorUnits, currency);

  return (subtotal: Subtotal, isApproximate: boolean): string => {
    const { converted, unconverted } = subtotal;
    const left = unconverted.map(text).join(', ');
    if (converted === null) return left === '' ? t('nothingCounted') : left;
    if (unconverted.length > 0) return t('partial', { amount: text(converted), amounts: left });
    return isApproximate ? t('approximate', { amount: text(converted) }) : text(converted);
  };
}
