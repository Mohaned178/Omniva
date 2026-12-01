import { Injectable } from '@nestjs/common';
import {
  calendarDateIn,
  costOfOwnership,
  crossRate,
  isoDayOf,
  occurrenceWindowFrom,
  type CostPart,
  type DayWindow,
  type ExchangeRate,
  type Money,
} from '@omniva/domain-rules';
import type { CostOfOwnership, ProjectedMoney } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { ExchangeRateCache } from '../../platform/rates/exchange-rate-cache.js';
import { MoneyRecords, type MoneyRecord } from '../../records/money-records.js';
import { TypeCatalog } from '../../records/type-catalog.js';
import { WorkspaceMainCurrency } from '../../workspaces/workspace-main-currency.js';
import { WorkspaceNotificationTimes } from '../../workspaces/workspace-notification-times.js';
import { projectedChargesOf } from './projected-charges-of.js';
import { recordedPartsOf } from './recorded-parts-of.js';

/** A member seeing what things cost: the money Obligations project, and what a record costs. */
@Injectable()
export class CostLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly moneyRecords: MoneyRecords,
    private readonly types: TypeCatalog,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly mainCurrency: WorkspaceMainCurrency,
    private readonly rateCache: ExchangeRateCache,
    private readonly clock: Clock,
  ) {}

  /** The Money records an Obligation projects in the occurrence window; none for other records. */
  async projectedMoneyOf(access: WorkspaceAccess, recordId: string): Promise<ProjectedMoney> {
    const window = await this.windowOf(access.workspaceId);
    const record = await this.database.$scopedTransaction(access, (transaction) =>
      this.moneyRecords.one(transaction, access.workspaceId, recordId),
    );
    const type = record === undefined ? undefined : this.types.find(record.typeKey);
    if (record === undefined || type === undefined) return { projected: [] };
    return {
      projected: projectedChargesOf(record, type, window).map(({ on, money }) => ({
        on: isoDayOf(on),
        amount: money,
      })),
    };
  }

  /**
   * What the record costs (GLOSSARY.md, Cost of ownership): the Money records and the
   * Obligations that cost it. A recorded amount counts as entered; an Obligation counts the
   * cycles it projects in the occurrence window, which the answer labels as projected.
   */
  async costOfOwnershipOf(access: WorkspaceAccess, recordId: string): Promise<CostOfOwnership> {
    const window = await this.windowOf(access.workspaceId);
    const records = await this.database.$scopedTransaction(access, (transaction) =>
      this.moneyRecords.costing(transaction, access.workspaceId, recordId),
    );
    const parts = records.flatMap((record) => this.partsOf(record, window));
    const mainCurrency = await this.mainCurrency.of(access.workspaceId);
    const cost = costOfOwnership({
      mainCurrency,
      rates: await this.ratesInto(mainCurrency, parts),
      parts,
    });
    const titles = new Map(records.map(({ id, title }) => [id, title]));
    return {
      ...cost,
      conversions: [...cost.conversions],
      recorded: unconvertedCopy(cost.recorded),
      projected: unconvertedCopy(cost.projected),
      total: unconvertedCopy(cost.total),
      included: cost.included.map((source) => ({
        ...source,
        title: titles.get(source.recordId) ?? '',
      })),
      projectedFrom: isoDayOf(window.from),
      projectedUntil: isoDayOf(window.until),
    };
  }

  private partsOf(record: MoneyRecord, window: DayWindow): readonly CostPart[] {
    const type = this.types.find(record.typeKey);
    if (type === undefined) return [];
    return [
      ...recordedPartsOf(record, type),
      ...projectedChargesOf(record, type, window).map(({ on, money }): CostPart => ({
        kind: 'projected',
        recordId: record.id,
        on,
        money,
      })),
    ];
  }

  /** The rates into the main currency for the currencies the parts are in, as far as they are known. */
  private async ratesInto(
    mainCurrency: string | null,
    parts: readonly CostPart[],
  ): Promise<readonly ExchangeRate[]> {
    if (mainCurrency === null) return [];
    const others = [...new Set(parts.map(({ money }) => money.currency))].filter(
      (currency) => currency !== mainCurrency,
    );
    if (others.length === 0) return [];
    const published = await this.rateCache.read();
    if (published === undefined) return [];
    return others
      .map((currency) => crossRate(published, currency, mainCurrency))
      .filter((rate) => rate !== undefined);
  }

  private async windowOf(workspaceId: string): Promise<DayWindow> {
    const { timeZone } = await this.notificationTimes.of(workspaceId);
    return occurrenceWindowFrom(calendarDateIn(this.clock.now(), timeZone));
  }
}

/** A subtotal with its list of amounts copied, so the answer owns what it holds. */
function unconvertedCopy<T extends { readonly unconverted: readonly Money[] }>(
  subtotal: T,
): Omit<T, 'unconverted'> & { unconverted: Money[] } {
  return { ...subtotal, unconverted: [...subtotal.unconverted] };
}
