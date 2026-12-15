import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/**
 * What Records core asks of Workspaces to count a day by the workspace's own clock: its time
 * zone, or the one days are counted in until the user chooses. Workspaces owns the setting, so it
 * answers inside the caller's transaction; Records only asks.
 */
export abstract class WorkspaceTimeZone {
  abstract timeZoneIn(transaction: DatabaseTransaction, workspaceId: string): Promise<string>;
}
