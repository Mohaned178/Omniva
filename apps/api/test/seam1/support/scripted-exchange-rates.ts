import type { PublishedRates } from '@omniva/domain-rules';
import { ExchangeRateSource } from '../../../src/platform/rates/exchange-rate-source.js';

/**
 * A provider of exchange rates that publishes what a test says, or fails when it says so, so
 * no test reaches the network. Until it publishes anything it is unreachable.
 */
export class ScriptedExchangeRates extends ExchangeRateSource {
  private published: PublishedRates | undefined;

  publish(rates: PublishedRates): void {
    this.published = rates;
  }

  /** The provider stops answering, as when it is down. */
  fail(): void {
    this.published = undefined;
  }

  latest(): Promise<PublishedRates> {
    return this.published === undefined
      ? Promise.reject(new Error('The scripted rate provider is down'))
      : Promise.resolve(this.published);
  }
}
