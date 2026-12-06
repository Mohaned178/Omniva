import { Injectable } from '@nestjs/common';
import type { RecordView } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { SensitiveFields } from './sensitive-fields.js';
import { toRecordView, type StoredRecord } from './stored-record.js';

/** Stored records as a member sees them, with their Sensitive fields opened. */
@Injectable()
export class RecordViews {
  constructor(private readonly sensitiveFields: SensitiveFields) {}

  async of(
    transaction: DatabaseTransaction,
    workspaceId: string,
    record: StoredRecord,
  ): Promise<RecordView> {
    const [view] = await this.allOf(transaction, workspaceId, [record]);
    if (view === undefined) throw new Error('No view was made of the record.');
    return view;
  }

  async allOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    records: readonly StoredRecord[],
  ): Promise<readonly RecordView[]> {
    const fields = await this.sensitiveFields.open(transaction, workspaceId, records);
    return records.map((record, index) => toRecordView(record, fields[index] ?? {}));
  }
}
