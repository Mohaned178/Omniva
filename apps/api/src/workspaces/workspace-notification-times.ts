import { Injectable } from '@nestjs/common';
import type { NotificationTimes } from '@omniva/domain-rules';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { storedNotificationTimesIn, storedQuietHoursOf } from './stored-notification-times.js';

/** Days are counted in UTC until the user chooses a time zone. */
const TIME_ZONE_UNTIL_CHOSEN = 'UTC';

/**
 * When a workspace's members may be notified, for Omniva's own work on it such as sending its
 * reminders: its time zone, or UTC until one is chosen, and its quiet hours.
 */
@Injectable()
export class WorkspaceNotificationTimes {
  constructor(private readonly database: ScopedDatabase) {}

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
