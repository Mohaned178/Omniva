import type { PublishedRates } from '@omniva/domain-rules';

/**
 * Where published exchange rates come from (GLOSSARY.md, Exchange rate). A port, so the
 * provider can change, and tests can script one without a network (CODING_STANDARDS §3).
 */
export abstract class ExchangeRateSource {
  /** The provider's latest published rates; rejects when it cannot be reached or understood. */
  abstract latest(): Promise<PublishedRates>;
}
