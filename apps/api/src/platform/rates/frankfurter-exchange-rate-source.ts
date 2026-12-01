import { Injectable } from '@nestjs/common';
import type { PublishedRates } from '@omniva/domain-rules';
import { isKnownCurrency } from '@omniva/schemas';
import { z } from 'zod';
import { AppConfig } from '../config/app-config.js';
import { ExchangeRateSource } from './exchange-rate-source.js';

const REQUEST_TIMEOUT_MS = 10_000;
/** The currency Omniva asks the rates against; any other is worked out through it. */
const BASE_CURRENCY = 'EUR';
/** What a conversion says published its rates, so the user sees where they came from. */
const SOURCE_NAME = 'frankfurter.dev';

/** One rate in the answer: what a unit of `base` is worth in `quote` (frankfurter.dev, v2). */
const RateRowSchema = z.object({
  date: z.iso.date(),
  base: z.string(),
  quote: z.string(),
  rate: z.number().positive(),
});
const RatesResponseSchema = z.array(RateRowSchema).min(1);

/**
 * Rates from Frankfurter's open API, which needs no key and gathers reference rates published
 * by central banks. The request names only the base currency: nothing of any user or workspace
 * is sent, and the client calls itself by no name but a generic one.
 */
@Injectable()
export class FrankfurterExchangeRateSource extends ExchangeRateSource {
  constructor(private readonly config: AppConfig) {
    super();
  }

  async latest(): Promise<PublishedRates> {
    const url = new URL(this.config.exchangeRatesUrl);
    url.searchParams.set('base', BASE_CURRENCY);
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'exchange-rate-client' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`The rate provider answered ${String(response.status)}`);
    const rows = RatesResponseSchema.parse(await response.json()).filter(
      ({ base, quote }) => base === BASE_CURRENCY && isKnownCurrency(quote),
    );
    if (rows.length === 0) throw new Error('The rate provider published no usable rates');
    return {
      base: BASE_CURRENCY,
      // Rates come from several publishers, each on its own day; the table is only as fresh as its oldest.
      date: rows.map(({ date }) => date).reduce((oldest, day) => (day < oldest ? day : oldest)),
      source: SOURCE_NAME,
      rates: Object.fromEntries(rows.map(({ quote, rate }) => [quote, rate])),
    };
  }
}
