import type { LifecycleState } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/**
 * Waits for any change in progress on the record and holds it until the caller commits, so
 * Omniva's own change and the user's never cross. Resolves to the record's lifecycle state, or
 * undefined when the workspace has no such record.
 */
export async function lockRecord(
  transaction: DatabaseTransaction,
  workspaceId: string,
  recordId: string,
): Promise<{ readonly lifecycleState: LifecycleState | null } | undefined> {
  const [record] = await transaction.$queryRaw<{ lifecycleState: LifecycleState | null }[]>`
    SELECT lifecycle_state AS "lifecycleState" FROM record
    WHERE workspace_id = ${workspaceId} AND id = ${recordId} FOR UPDATE`;
  return record;
}
