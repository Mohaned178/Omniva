import { describe, expect, it } from 'vitest';
import { crossRate, type PublishedRates } from './cross-rate.js';

const PUBLISHED: PublishedRates = {
  base: 'EUR',
  date: '2027-02-26',
  source: 'test-provider',
  rates: { USD: 1.25, GBP: 0.8, JPY: 160 },
};

describe('an exchange rate from a published table', () => {
  it('is the published rate itself when converting from the base currency', () => {
    expect(crossRate(PUBLISHED, 'EUR', 'USD')).toEqual({
      from: 'EUR',
      to: 'USD',
      rate: 1.25,
      publishedOn: '2027-02-26',
      source: 'test-provider',
    });
  });

  it('is the inverse of the published rate when converting into the base currency', () => {
    expect(crossRate(PUBLISHED, 'USD', 'EUR')?.rate).toBeCloseTo(0.8, 10);
  });

  it('goes between two other currencies through the base', () => {
    // A pound is 1.25 euros and a euro is 1.25 dollars, so a pound is 1.5625 dollars.
    expect(crossRate(PUBLISHED, 'GBP', 'USD')?.rate).toBeCloseTo(1.5625, 10);
  });

  it('has no rate for a currency the table does not publish', () => {
    expect(crossRate(PUBLISHED, 'EUR', 'CHF')).toBeUndefined();
    expect(crossRate(PUBLISHED, 'CHF', 'USD')).toBeUndefined();
  });

  it('has no rate from a currency to itself', () => {
    expect(crossRate(PUBLISHED, 'USD', 'USD')).toBeUndefined();
  });
});
