import { Injectable } from '@nestjs/common';
import type { NotificationTimes } from '@omniva/domain-rules';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { WorkspaceTimeZone } from '../records/workspace-time-zone.js';
import {
  storedNotificationTimesIn,
  storedQuietHoursOf,
  TIME_ZONE_UNTIL_CHOSEN,
} from './stored-notification-times.js';

/**
 * When a workspace's members may be notified, for Omniva's own work on it such as sending its
 * reminders: its time zone, or UTC until one is chosen, and its quiet hours.
 */
@Injectable()
export class WorkspaceNotificationTimes extends WorkspaceTimeZone {
  constructor(private readonly database: ScopedDatabase) {
    super();
  }

  async timeZoneIn(transaction: DatabaseTransaction, workspaceId: string): Promise<string> {
    const { timeZone } = await storedNotificationTimesIn(transaction, workspaceId);
    return timeZone ?? TIME_ZONE_UNTIL_CHOSEN;
  }

  async of(workspaceId: string): Promise<NotificationTimes> {
    const stored = await this.database.$scopedTransaction({ workspaceId }, (tx) =>
      storedNotificationTimesIn(tx, workspaceId),
    );
    return {
      timeZone: stored.timeZone ?? TIME_ZONE_UNTIL_CHOSEN,
      quietHours: storedQuietHoursOf(stored),
    };
  }
}
