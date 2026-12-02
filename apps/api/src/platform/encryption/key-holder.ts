import type { DatabaseTransaction } from '../database/database-transaction.js';

/**
 * Who holds the key a workspace's files and Sensitive fields are encrypted with, apart from
 * where the bytes are kept (FileStorage): the Vault seam of system design D6. Today Omniva holds
 * every Workspace key through its master key; a future Vault would hold its key with the user.
 * Also the DI token.
 */
export abstract class KeyHolder {
  /** The workspace's key, made the first time it is needed, in a transaction of its own. */
  abstract keyFor(workspaceId: string): Promise<Buffer>;

  /** As `keyFor`, inside the caller's scoped transaction for the workspace. */
  abstract keyIn(transaction: DatabaseTransaction, workspaceId: string): Promise<Buffer>;
}
