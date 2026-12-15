import { Injectable } from '@nestjs/common';
import type { RecurrenceRule } from '@omniva/domain-rules';
import { RecordFieldsSchema, type LifecycleState, type RecordFields } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { KeyDateReader, type RemindableKeyDate } from './key-dates/key-date-reader.js';
import { keptRecurrenceOf } from './recurrence/kept-recurrence.js';
import { TypeCatalog } from './type-catalog.js';

/**
 * A record that carries money (a Money record, or an Obligation that costs each cycle), with
 * what is needed to total it: its fields, lifecycle state and the Key date that repeats.
 */
export interface MoneyRecord {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly block: 'money_record' | 'obligation';
  readonly lifecycleState: LifecycleState | null;
  readonly fields: RecordFields;
  /** An Obligation's Key date that repeats, with its next day and how it repeats. */
  readonly repeatingKeyDate: RemindableKeyDate | undefined;
  /** How the record's cycle repeats, whether or not it renews on its own; none if it does not. */
  readonly cycle: RecurrenceRule | undefined;
}

/** A record whose own cost is asked for: what Finance needs to read the price it was bought at. */
export interface CostSubject {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly fields: RecordFields;
}

const MONEY_BLOCKS = ['money_record', 'obligation'] as const;
const COSTING_RELATIONSHIPS = ['costs'] as const;
const COSTING_PLAN_RELATIONSHIPS = ['costs', 'part_of'] as const;

/**
 * Records core's interface for the records that carry money, for Finance, inside the caller's
 * scoped transaction. It reads; what the money adds up to is Finance's to decide.
 */
@Injectable()
export class MoneyRecords {
  constructor(
    private readonly keyDates: KeyDateReader,
    private readonly types: TypeCatalog,
  ) {}

  /** The record itself, when it carries money; nothing when it is another kind of record. */
  async one(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<MoneyRecord | undefined> {
    const stored = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: MONEY_RECORD_SELECT,
    });
    if (stored === null) throw new RecordNotFound('No such record.');
    return this.carryingMoney(transaction, workspaceId, stored);
  }

  /** The record whose cost is asked for, with its own fields (an Item's purchase price is one). */
  async subject(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<CostSubject> {
    const stored = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: { id: true, title: true, typeKey: true, fields: true },
    });
    if (stored === null) throw new RecordNotFound('No such record.');
    return { ...stored, fields: RecordFieldsSchema.parse(stored.fields) };
  }

  /**
   * The Obligations in use, active or ending, newest first: each is a commitment that still
   * costs, until the user confirms it ended. Archived ones are put away and left out.
   */
  async obligationsInUse(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<readonly MoneyRecord[]> {
    const stored = await transaction.record.findMany({
      where: {
        workspaceId,
        block: 'obligation',
        isArchived: false,
        lifecycleState: { in: ['active', 'ending'] },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: MONEY_RECORD_SELECT,
    });
    const records = await Promise.all(
      stored.map((record) => this.carryingMoney(transaction, workspaceId, record)),
    );
    return records.filter((record) => record !== undefined);
  }

  /**
   * The records in use that cost the record: those with a *costs* link to it, the cost being
   * the end linked from (a purchase *costs* the car, not the other way round). What is *part
   * of* a Plan costs it too, as what is sorted into a Trip is linked (spec H7 118, 122). A
   * record put away in the archive no longer counts, and one linked both ways counts once.
   */
  async costing(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly MoneyRecord[]> {
    const target = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: { block: true },
    });
    if (target === null) throw new RecordNotFound('No such record.');
    const relationships =
      target.block === 'plan' ? COSTING_PLAN_RELATIONSHIPS : COSTING_RELATIONSHIPS;
    const links = await transaction.link.findMany({
      where: {
        workspaceId,
        toRecordId: recordId,
        relationship: { in: [...relationships] },
        from: { isArchived: false, block: { in: [...MONEY_BLOCKS] } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { from: { select: MONEY_RECORD_SELECT } },
    });
    const distinctCostSources = [...new Map(links.map(({ from }) => [from.id, from])).values()];
    const records = await Promise.all(
      distinctCostSources.map((from) => this.carryingMoney(transaction, workspaceId, from)),
    );
    return records.filter((record) => record !== undefined);
  }

  private async carryingMoney(
    transaction: DatabaseTransaction,
    workspaceId: string,
    stored: StoredMoneyRecord,
  ): Promise<MoneyRecord | undefined> {
    const { block } = stored;
    if (block !== 'money_record' && block !== 'obligation') return undefined;
    const repeatingField = this.types.find(stored.typeKey)?.recurringKeyDateField;
    const keyDates =
      repeatingField === undefined
        ? []
        : await this.keyDates.ofRecord(transaction, workspaceId, stored.id);
    return {
      id: stored.id,
      title: stored.title,
      typeKey: stored.typeKey,
      block,
      lifecycleState: stored.lifecycleState,
      // Written only after validation against the Type, but JSON comes back untyped (§4).
      fields: RecordFieldsSchema.parse(stored.fields),
      repeatingKeyDate: keyDates.find(({ fieldKey }) => fieldKey === repeatingField),
      cycle: keptRecurrenceOf(stored)?.rule,
    };
  }
}

const MONEY_RECORD_SELECT = {
  id: true,
  title: true,
  typeKey: true,
  block: true,
  lifecycleState: true,
  fields: true,
  recurrenceRule: true,
  recurrenceStartsOn: true,
  isAutoRenewing: true,
} as const;

interface StoredMoneyRecord {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly block: string;
  readonly lifecycleState: LifecycleState | null;
  readonly fields: unknown;
  readonly recurrenceRule: string | null;
  readonly recurrenceStartsOn: Date | null;
  readonly isAutoRenewing: boolean | null;
}
