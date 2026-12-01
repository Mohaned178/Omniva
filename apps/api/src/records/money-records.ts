import { Injectable } from '@nestjs/common';
import { RecordFieldsSchema, type LifecycleState, type RecordFields } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { KeyDateReader, type RemindableKeyDate } from './key-dates/key-date-reader.js';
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
}

const MONEY_BLOCKS = ['money_record', 'obligation'] as const;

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

  /**
   * The records in use that cost the record: those with a *costs* link to it, the cost being
   * the end linked from (a purchase *costs* the car, not the other way round). A record put
   * away in the archive no longer counts.
   */
  async costing(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<readonly MoneyRecord[]> {
    await this.one(transaction, workspaceId, recordId);
    const links = await transaction.link.findMany({
      where: {
        workspaceId,
        toRecordId: recordId,
        relationship: 'costs',
        from: { isArchived: false, block: { in: [...MONEY_BLOCKS] } },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { from: { select: MONEY_RECORD_SELECT } },
    });
    const records = await Promise.all(
      links.map(({ from }) => this.carryingMoney(transaction, workspaceId, from)),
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
} as const;

interface StoredMoneyRecord {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly block: string;
  readonly lifecycleState: LifecycleState | null;
  readonly fields: unknown;
}
