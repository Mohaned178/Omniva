import { Injectable } from '@nestjs/common';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** Capture & Ingestion's interface for how much waits in the Inbox, inside the caller's transaction. */
@Injectable()
export class InboxSize {
  /** The Captures not yet sorted into a record. */
  async of(transaction: DatabaseTransaction, workspaceId: string): Promise<number> {
    return transaction.capture.count({ where: { workspaceId, sortedAt: null } });
  }
}
