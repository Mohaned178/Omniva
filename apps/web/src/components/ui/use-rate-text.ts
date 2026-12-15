import { useFormatter } from 'next-intl';

/** How many significant figures an exchange rate is shown to, wherever one is shown. */
const RATE_SIGNIFICANT_FIGURES = 4;

/**
 * Writes an exchange rate to four significant figures, so a long rate (0.017050298…) reads as
 * 0.01705 and a small difference between two rates stays visible.
 */
export function useRateText() {
  const format = useFormatter();
  return (rate: number): string =>
    format.number(rate, {
      minimumSignificantDigits: RATE_SIGNIFICANT_FIGURES,
      maximumSignificantDigits: RATE_SIGNIFICANT_FIGURES,
    });
}
