import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { storedRecordOf, type StoredRecord } from '../../records/stored-record.js';
import { NotAnItem } from './errors/not-an-item.js';

const ITEM_BLOCK = 'item';

/** The Item with this id in the workspace; any other record is refused (GLOSSARY.md, Item). */
export async function itemOf(
  transaction: DatabaseTransaction,
  access: WorkspaceAccess,
  recordId: string,
): Promise<StoredRecord> {
  const record = await storedRecordOf(transaction, access, recordId);
  if (record.block !== ITEM_BLOCK) throw new NotAnItem('This applies to an Item only.');
  return record;
}
