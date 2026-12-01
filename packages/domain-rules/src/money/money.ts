/**
 * An amount of money (GLOSSARY.md, Money record): whole minor units of one currency, such as
 * cents, and the ISO 4217 code of that currency. Never a fraction, so sums stay exact.
 */
export interface Money {
  readonly minorUnits: number;
  readonly currency: string;
}
