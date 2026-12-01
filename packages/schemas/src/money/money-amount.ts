import { z } from 'zod';
import { CurrencyCodeSchema } from './currency-code.js';

/** An amount of money: whole minor units, such as cents, and the currency they are in. */
export const MoneyAmountSchema = z
  .object({ minorUnits: z.int(), currency: CurrencyCodeSchema })
  .meta({ id: 'MoneyAmount' });
export type MoneyAmount = z.infer<typeof MoneyAmountSchema>;
