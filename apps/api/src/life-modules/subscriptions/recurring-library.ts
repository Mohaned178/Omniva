import { Injectable } from '@nestjs/common';
import {
  isoDayOf,
  monthlyCostOf,
  recurringTotals,
  yearlyCostOf,
  type Commitment,
  type ExchangeRate,
  type Money,
} from '@omniva/domain-rules';
import {
  moneyFieldOf,
  type LifeModule,
  type RecurringItem,
  type RecurringView,
  type TypeDefinition,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { MoneyRecords, type MoneyRecord } from '../../records/money-records.js';
import { TypeCatalog } from '../../records/type-catalog.js';
import { WorkspaceMainCurrency } from '../../workspaces/workspace-main-currency.js';
import { MainCurrencyRates } from '../finance/main-currency-rates.js';
import { moneyIn } from '../finance/money-in.js';
import { subtotalViewOf } from '../finance/subtotal-view.js';

/** An Obligation in use that costs each cycle, with the Type that says what a cycle costs. */
interface CostingObligation {
  readonly record: MoneyRecord;
  readonly type: TypeDefinition;
}

/** A member seeing everything they are committed to, across modules (GLOSSARY.md, All recurring). */
@Injectable()
export class RecurringLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly moneyRecords: MoneyRecords,
    private readonly types: TypeCatalog,
    private readonly mainCurrency: WorkspaceMainCurrency,
    private readonly rates: MainCurrencyRates,
  ) {}

  /**
   * The Obligations in use whose Type costs each cycle (a Free trial has an end and no cycle),
   * soonest renewal first and the undated last, with what they add up to a month and a year in
   * the main currency, in all and by area. A commitment with no price or no cycle yet is listed
   * and left out of the totals, so the totals say what they count.
   */
  async view(access: WorkspaceAccess): Promise<RecurringView> {
    const records = await this.database.$scopedTransaction(access, (transaction) =>
      this.moneyRecords.obligationsInUse(transaction, access.workspaceId),
    );
    const commitments = records.flatMap((record) => {
      const type = this.types.find(record.typeKey);
      return type?.cycleCost === undefined ? [] : [{ record, type }];
    });
    const mainCurrency = await this.mainCurrency.of(access.workspaceId);
    const items = commitments.map(itemOf).sort(soonestFirst);
    const rates = await this.rates.into(
      mainCurrency,
      items.flatMap(({ price }) => (price === null ? [] : [price.currency])),
    );
    const totals = (of: readonly RecurringItem[]) => totalsOf(mainCurrency, rates, of);
    const overall = totals(items);
    return {
      mainCurrency,
      items,
      monthly: subtotalViewOf(overall.monthly),
      yearly: subtotalViewOf(overall.yearly),
      byArea: areasOf(items).map((homeModule) => {
        const { monthly, yearly } = totals(items.filter((item) => item.homeModule === homeModule));
        return { homeModule, monthly: subtotalViewOf(monthly), yearly: subtotalViewOf(yearly) };
      }),
      isApproximate: overall.isApproximate,
      conversions: overall.conversions.map((rate) => ({ ...rate })),
    };
  }
}

function itemOf({ record, type }: CostingObligation): RecurringItem {
  const cost = priceOf(record, type);
  const rule = record.cycle;
  const day = record.repeatingKeyDate?.date?.day;
  const counted = cost !== undefined && rule !== undefined ? { cost, rule } : undefined;
  return {
    recordId: record.id,
    title: record.title,
    typeKey: record.typeKey,
    homeModule: type.homeModule,
    lifecycleState: record.lifecycleState === 'ending' ? 'ending' : 'active',
    price: cost ?? null,
    cycle: rule === undefined ? null : { ...rule },
    nextRenewalOn: day === undefined ? null : isoDayOf(day),
    nextRenewalPrecision: record.repeatingKeyDate?.date?.precision ?? null,
    monthly: counted === undefined ? null : monthlyCostOf(counted.cost, counted.rule),
    yearly: counted === undefined ? null : yearlyCostOf(counted.cost, counted.rule),
    isCounted: counted !== undefined,
  };
}

/** What one cycle costs, as the Type says where to find it on the record. */
function priceOf(record: MoneyRecord, type: TypeDefinition): Money | undefined {
  const field =
    type.cycleCost === undefined ? undefined : moneyFieldOf(type, type.cycleCost.amountField);
  return field === undefined ? undefined : moneyIn(record.fields, field);
}

/** Soonest renewal first, those with no date last; the same day, by title. */
function soonestFirst(a: RecurringItem, b: RecurringItem): number {
  if (a.nextRenewalOn === b.nextRenewalOn) return a.title.localeCompare(b.title);
  if (a.nextRenewalOn === null) return 1;
  if (b.nextRenewalOn === null) return -1;
  return a.nextRenewalOn.localeCompare(b.nextRenewalOn);
}

function areasOf(items: readonly RecurringItem[]): readonly LifeModule[] {
  return [...new Set(items.map(({ homeModule }) => homeModule))].sort();
}

function totalsOf(
  mainCurrency: string | null,
  rates: readonly ExchangeRate[],
  items: readonly RecurringItem[],
) {
  const commitments = items.map(({ recordId, price, cycle }): Commitment => ({
    id: recordId,
    ...(price !== null && { cost: price }),
    ...(cycle !== null && { rule: cycle }),
  }));
  return recurringTotals({ mainCurrency, rates, commitments });
}
