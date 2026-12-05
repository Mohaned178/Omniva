import { Injectable } from '@nestjs/common';
import { crossRate, type ExchangeRate } from '@omniva/domain-rules';
import { ExchangeRateCache } from '../../platform/rates/exchange-rate-cache.js';

/** The exchange rates (GLOSSARY.md) that put amounts into a workspace's main currency. */
@Injectable()
export class MainCurrencyRates {
  constructor(private readonly rateCache: ExchangeRateCache) {}

  /**
   * The rates into the main currency for the currencies given, as far as they are known: a
   * currency with no published rate is left out, and so is left unconverted by whoever totals it.
   */
  async into(
    mainCurrency: string | null,
    currencies: readonly string[],
  ): Promise<readonly ExchangeRate[]> {
    if (mainCurrency === null) return [];
    const others = [...new Set(currencies)].filter((currency) => currency !== mainCurrency);
    if (others.length === 0) return [];
    const published = await this.rateCache.read();
    if (published === undefined) return [];
    return others
      .map((currency) => crossRate(published, currency, mainCurrency))
      .filter((rate) => rate !== undefined);
  }
}
