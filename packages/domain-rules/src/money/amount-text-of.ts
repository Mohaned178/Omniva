import { minorUnitDigits } from './minor-unit-digits.js';

/** An amount in minor units written as a person writes it: `489.50`, or `1000` for the yen. */
export function amountTextOf(minorUnits: number, currency: string): string {
  const digits = minorUnitDigits(currency);
  const sign = minorUnits < 0 ? '-' : '';
  const absolute = String(Math.abs(minorUnits)).padStart(digits + 1, '0');
  if (digits === 0) return `${sign}${absolute}`;
  return `${sign}${absolute.slice(0, -digits)}.${absolute.slice(-digits)}`;
}
