/**
 * How many digits a currency's minor unit sits after the decimal point: 2 for the euro's cent,
 * 0 for the yen, 3 for the Kuwaiti dinar's fils. A code the platform does not know has 2.
 */
export function minorUnitDigits(currency: string): number {
  return (
    new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
      .maximumFractionDigits ?? 2
  );
}
