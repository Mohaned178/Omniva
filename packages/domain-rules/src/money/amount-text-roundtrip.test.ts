import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { amountTextOf } from './amount-text-of.js';
import { minorUnitsOfAmountText } from './minor-units-of-amount-text.js';

describe('writing an amount as a person does', () => {
  it('writes minor units as a decimal in the currency’s own digits', () => {
    expect(amountTextOf(48_950, 'EUR')).toBe('489.50');
    expect(amountTextOf(5, 'EUR')).toBe('0.05');
    expect(amountTextOf(1_000, 'JPY')).toBe('1000');
    expect(amountTextOf(10_500, 'KWD')).toBe('10.500');
    expect(amountTextOf(-250, 'EUR')).toBe('-2.50');
  });

  it('reads a decimal back into minor units exactly', () => {
    expect(minorUnitsOfAmountText('489.50', 'EUR')).toBe(48_950);
    expect(minorUnitsOfAmountText('489.5', 'EUR')).toBe(48_950);
    expect(minorUnitsOfAmountText('489', 'EUR')).toBe(48_900);
    expect(minorUnitsOfAmountText('1000', 'JPY')).toBe(1_000);
    expect(minorUnitsOfAmountText('-2.50', 'EUR')).toBe(-250);
    expect(minorUnitsOfAmountText(' 12.30 ', 'EUR')).toBe(1_230);
  });

  it('refuses text that is not an amount, or has finer digits than the currency has', () => {
    expect(minorUnitsOfAmountText('', 'EUR')).toBeUndefined();
    expect(minorUnitsOfAmountText('twelve', 'EUR')).toBeUndefined();
    expect(minorUnitsOfAmountText('1.234', 'EUR')).toBeUndefined();
    expect(minorUnitsOfAmountText('10.5', 'JPY')).toBeUndefined();
    expect(minorUnitsOfAmountText('1e3', 'EUR')).toBeUndefined();
    expect(minorUnitsOfAmountText('99999999999999999999', 'EUR')).toBeUndefined();
  });

  it('reads back whatever it wrote, in any currency', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -1_000_000_000_000, max: 1_000_000_000_000 }),
        fc.constantFrom('EUR', 'JPY', 'KWD', 'USD'),
        (minorUnits, currency) => {
          expect(minorUnitsOfAmountText(amountTextOf(minorUnits, currency), currency)).toBe(
            minorUnits,
          );
        },
      ),
    );
  });
});
