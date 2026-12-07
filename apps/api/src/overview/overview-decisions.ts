import { Injectable } from '@nestjs/common';
import {
  chooseDecision,
  dayNumberOf,
  isoDayOf,
  type DecisionCandidate,
} from '@omniva/domain-rules';
import {
  moneyFieldOf,
  type CalendarDate,
  type KeyDateAttentionItem,
  type MoneyAmount,
  type OverviewDecision,
  type TypeDefinition,
} from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { renewalFieldOf } from '../records/key-dates/key-date-roles.js';
import { KeyDateReader, type RemindableKeyDate } from '../records/key-dates/key-date-reader.js';
import type { MoneyRecord } from '../records/money-records.js';
import { TypeCatalog } from '../records/type-catalog.js';

/** What the decision card needs to ask about one candidate, beyond what the rule weighs. */
interface Candidate extends DecisionCandidate {
  readonly record: RemindableKeyDate['record'] & { readonly id: string };
  readonly amount: MoneyAmount | null;
  readonly cycle: OverviewDecision['cycle'];
}

/**
 * What a cycle of each Obligation costs, as its Type says where to find the price on the record
 * (Records core reads the fields; money stays "expected", ADR 0003). An Obligation with no price
 * yet has no entry.
 */
export function expectedAmountsOf(
  obligations: readonly MoneyRecord[],
  types: TypeCatalog,
): ReadonlyMap<string, MoneyAmount> {
  const amounts = new Map<string, MoneyAmount>();
  for (const { id, typeKey, fields } of obligations) {
    const type = types.find(typeKey);
    const field = type?.cycleCost && moneyFieldOf(type, type.cycleCost.amountField);
    if (field === undefined || field === null) continue;
    const minorUnits = fields[field.amountField];
    const currency = fields[field.currencyField];
    if (typeof minorUnits === 'number' && typeof currency === 'string') {
      amounts.set(id, { minorUnits, currency });
    }
  }
  return amounts;
}

/**
 * Picks the one decision the Overview's card puts to the user (frontend plan, Q4) from what
 * records already hold: a renewal inside its window that the user has not handled, an Ending
 * commitment whose date has come, or a record that has expired. The choosing is a domain rule;
 * this reads the candidates for it.
 */
@Injectable()
export class OverviewDecisions {
  constructor(
    private readonly keyDates: KeyDateReader,
    private readonly types: TypeCatalog,
  ) {}

  async of(
    transaction: DatabaseTransaction,
    workspaceId: string,
    {
      today,
      upcoming,
      obligations,
      amounts,
    }: {
      readonly today: CalendarDate;
      /** The attention list's dates: a renewal is asked about only while one is on it. */
      readonly upcoming: readonly KeyDateAttentionItem[];
      readonly obligations: readonly MoneyRecord[];
      readonly amounts: ReadonlyMap<string, MoneyAmount>;
    },
  ): Promise<OverviewDecision | null> {
    const expired = await this.keyDates.datedWithin(transaction, workspaceId, {
      to: today,
      lifecycleState: 'expired',
    });
    const candidates = [
      ...obligations.flatMap((obligation) =>
        this.obligationCandidates(obligation, upcoming, amounts),
      ),
      ...expired.flatMap((keyDate) => this.expiredCandidates(keyDate)),
    ];
    const chosen = chooseDecision(candidates, today);
    if (chosen === undefined) return null;
    return {
      kind: chosen.kind,
      recordId: chosen.recordId,
      recordTitle: chosen.record.title,
      typeKey: chosen.record.typeKey,
      module: chosen.record.homeModule,
      fieldKey: chosen.fieldKey,
      date: isoDayOf(chosen.date),
      daysUntil: dayNumberOf(chosen.date) - dayNumberOf(today),
      amount: chosen.amount,
      cycle: chosen.cycle,
    };
  }

  private obligationCandidates(
    obligation: MoneyRecord,
    upcoming: readonly KeyDateAttentionItem[],
    amounts: ReadonlyMap<string, MoneyAmount>,
  ): readonly Candidate[] {
    const keyDate = obligation.repeatingKeyDate;
    if (keyDate?.date?.precision !== 'exact') return [];
    const day = keyDate.date.day;
    const kind = obligation.lifecycleState === 'ending' ? 'ending' : 'renewal';
    const isOnAttentionList = upcoming.some(
      (item) =>
        item.recordId === keyDate.recordId &&
        item.fieldKey === keyDate.fieldKey &&
        item.date === isoDayOf(day),
    );
    // A renewal the user handled or snoozed is off the list, so it is not asked about again.
    if (kind === 'renewal' && !isOnAttentionList) return [];
    return [
      {
        kind,
        recordId: keyDate.recordId,
        fieldKey: keyDate.fieldKey,
        date: day,
        reminderDaysBefore: keyDate.reminderDaysBefore,
        record: { ...keyDate.record, id: obligation.id },
        amount: amounts.get(obligation.id) ?? null,
        cycle: obligation.cycle === undefined ? null : { ...obligation.cycle },
      },
    ];
  }

  /** A record that expired waits for its new date, on the date its Type says it expires on. */
  private expiredCandidates(keyDate: RemindableKeyDate): readonly Candidate[] {
    const type: TypeDefinition | undefined = this.types.find(keyDate.record.typeKey);
    if (keyDate.date?.precision !== 'exact') return [];
    if (type === undefined || renewalFieldOf(type) !== keyDate.fieldKey) return [];
    return [
      {
        kind: 'expired',
        recordId: keyDate.recordId,
        fieldKey: keyDate.fieldKey,
        date: keyDate.date.day,
        reminderDaysBefore: keyDate.reminderDaysBefore,
        record: { ...keyDate.record, id: keyDate.recordId },
        amount: null,
        cycle: null,
      },
    ];
  }
}
