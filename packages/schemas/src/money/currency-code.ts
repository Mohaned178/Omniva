import { z } from 'zod';

/** Whether the platform knows the ISO 4217 code, such as "EUR". */
export function isKnownCurrency(code: string): boolean {
  return Intl.supportedValuesOf('currency').includes(code);
}

/** A currency by its ISO 4217 code, in capitals (GLOSSARY.md, Money record). */
export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'A currency code in capitals, such as EUR')
  .refine(isKnownCurrency, 'A currency code such as EUR')
  .meta({ id: 'CurrencyCode', example: 'EUR' });
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;
