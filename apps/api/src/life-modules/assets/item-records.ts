import { Injectable } from '@nestjs/common';
import type { RecordView } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { RecordLookup } from '../../records/record-lookup.js';
import { NotAnItem } from './errors/not-an-item.js';

const ITEM_BLOCK = 'item';

/** Finding the Item an action is about (GLOSSARY.md, Item). */
@Injectable()
export class ItemRecords {
  constructor(private readonly lookup: RecordLookup) {}

  /** The Item with this id in the workspace; any other record is refused. */
  async itemIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<RecordView> {
    const { record, block } = await this.lookup.inTransaction(transaction, access, recordId);
    if (block !== ITEM_BLOCK) throw new NotAnItem('This applies to an Item only.');
    return record;
  }
}
