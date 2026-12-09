import { MISSING_DATE_TEXT, parseDateValue } from '@omniva/domain-rules';

/** How well the user knows a date (spec D42). */
export type Precision = 'exact' | 'month' | 'missing';

const MONTH_TEXT_LENGTH = 7;

/** The precision an `<option>` value names; anything else is an exact day. */
export function precisionOf(optionValue: string): Precision {
  if (optionValue === 'month' || optionValue === 'missing') return optionValue;
  return 'exact';
}

/** The precision a date's text already has. */
export function precisionOfText(value: string): Precision {
  return parseDateValue(value)?.precision ?? 'exact';
}

/** What the field holds after the user changes how well they know the date. */
export function valueAfterChangingTo(precision: Precision, current: string): string {
  switch (precision) {
    case 'missing':
      return MISSING_DATE_TEXT;
    case 'month':
      // Keep the month of a day already given; a month input can't hold a day.
      return parseDateValue(current)?.precision === 'exact'
        ? current.slice(0, MONTH_TEXT_LENGTH)
        : '';
    case 'exact':
      return '';
    default: {
      const unknownPrecision: never = precision;
      return String(unknownPrecision);
    }
  }
}
