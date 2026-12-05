import { minorUnitDigits } from './minor-unit-digits.js';

/** A decimal with an optional sign and, when it has a point, digits after it. */
const AMOUNT_TEXT = /^(-?)(\d+)(?:\.(\d+))?$/;

/**
 * The minor units an amount written as a person writes it comes to, worked out from the digits
 * and never through a fraction, so nothing is lost. Undefined for text that is not an amount,
 * has finer digits than the currency's minor unit, or is too large to hold exactly.
 */
export function minorUnitsOfAmountText(text: string, currency: string): number | undefined {
  const match = AMOUNT_TEXT.exec(text.trim());
  if (match === null) return undefined;
  const [, sign = '', whole = '', fraction = ''] = match;
  const digits = minorUnitDigits(currency);
  if (fraction.length > digits) return undefined;
  const minorUnits = Number(`${whole}${fraction.padEnd(digits, '0')}`);
  if (!Number.isSafeInteger(minorUnits)) return undefined;
  return sign === '-' ? -minorUnits || 0 : minorUnits;
}
