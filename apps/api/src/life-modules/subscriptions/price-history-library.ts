import { Injectable } from '@nestjs/common';
import { priceHistory, type PriceEdit } from '@omniva/domain-rules';
import { moneyFieldOf, type PriceHistory, type RecordView } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { RecordLibrary } from '../../records/record-library.js';
import { TypeCatalog } from '../../records/type-catalog.js';

/** A member seeing the prices an Obligation has had (GLOSSARY.md, Price history). */
@Injectable()
export class PriceHistoryLibrary {
  constructor(
    private readonly records: RecordLibrary,
    private readonly types: TypeCatalog,
    private readonly clock: Clock,
  ) {}

  /**
   * Read from the record's own history: each edit to the field that holds what a cycle costs.
   * A change of currency starts the history again, since prices in two currencies are not a
   * change in price. A record whose Type costs nothing each cycle has no prices.
   */
  async of(access: WorkspaceAccess, recordId: string): Promise<PriceHistory> {
    const record = await this.records.get(access, recordId);
    const { entries } = await this.records.history(access, recordId);
    const priceField = this.priceFieldOf(record);
    if (priceField === undefined) return NO_PRICES;
    const amountKey = `fields.${priceField.amountField}`;
    const currencyKey = `fields.${priceField.currencyField}`;
    const changesOf = (field: string) =>
      entries.flatMap(({ occurredAt, changes }) =>
        changes
          .filter((change) => change.field === field)
          .map((change) => ({ occurredAt, change })),
      );
    const lastCurrencyChange = changesOf(currencyKey).at(-1)?.occurredAt;
    const edits = changesOf(amountKey)
      .filter(
        ({ occurredAt }) => lastCurrencyChange === undefined || occurredAt > lastCurrencyChange,
      )
      .map(({ occurredAt, change }): PriceEdit => ({
        at: new Date(occurredAt),
        before: minorUnitsOf(change.before),
        after: minorUnitsOf(change.after),
      }));
    const currency = record.fields[priceField.currencyField];
    const current = record.fields[priceField.amountField];
    if (typeof currency !== 'string') return NO_PRICES;
    const history = priceHistory({
      createdAt: new Date(lastCurrencyChange ?? record.createdAt),
      edits,
      now: this.clock.now(),
      ...(typeof current === 'number' && { currentMinorUnits: current }),
    });
    return {
      currency,
      prices: history.prices.map(({ since, minorUnits }) => ({
        since: since.toISOString(),
        amount: { minorUnits, currency },
      })),
      yearOnYear:
        history.yearOnYear === undefined
          ? null
          : {
              from: { minorUnits: history.yearOnYear.from, currency },
              to: { minorUnits: history.yearOnYear.to, currency },
              percent: history.yearOnYear.percent,
            },
    };
  }

  private priceFieldOf({ typeKey }: RecordView) {
    const type = this.types.find(typeKey);
    return type?.cycleCost === undefined
      ? undefined
      : moneyFieldOf(type, type.cycleCost.amountField);
  }
}

/** What a record with no price has. */
const NO_PRICES: PriceHistory = { currency: null, prices: [], yearOnYear: null };

/** A history value that is a whole number of minor units; anything else is no price. */
function minorUnitsOf(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}
