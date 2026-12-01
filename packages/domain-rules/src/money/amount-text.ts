import { minorUnitDigits } from './minor-unit-digits.js';

/** A decimal with an optional sign and, when it has a point, digits after it. */
const AMOUNT_TEXT = /^(-?)(\d+)(?:\.(\d+))?$/;

/** An amount in minor units written as a person writes it: `489.50`, or `1000` for the yen. */
export function amountTextOf(minorUnits: number, currency: string): string {
  const digits = minorUnitDigits(currency);
  const sign = minorUnits < 0 ? '-' : '';
  const absolute = String(Math.abs(minorUnits)).padStart(digits + 1, '0');
  if (digits === 0) return `${sign}${absolute}`;
  return `${sign}${absolute.slice(0, -digits)}.${absolute.slice(-digits)}`;
}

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
