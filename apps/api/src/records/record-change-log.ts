import { Injectable } from '@nestjs/common';
import {
  ActivityTimeline,
  type TimelineChange,
  type TimelineDeletion,
} from '../history/activity-timeline.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordChangeAnnouncer } from './change-notifications/record-change-announcer.js';
import type { RecordChangeNotification } from './change-notifications/record-change-notification.js';

/**
 * Notes each change to a record inside the transaction that makes it (ADR 0008,
 * CODING_STANDARDS §2): its Activity Timeline entry and its durable change notification, so
 * the change, its history and its announcement are saved together or not at all.
 */
@Injectable()
export class RecordChangeLog {
  constructor(
    private readonly timeline: ActivityTimeline,
    private readonly announcer: RecordChangeAnnouncer,
  ) {}

  async note(transaction: DatabaseTransaction, change: TimelineChange): Promise<void> {
    await this.timeline.note(transaction, change);
    await this.announce(transaction, {
      workspaceId: change.workspaceId,
      recordId: change.recordId,
      action: change.action,
      occurredAt: change.occurredAt,
    });
  }

  /**
   * Announces a change whose Activity Timeline entry is written elsewhere: a record made by an
   * import is one of a batch, and the batch has the one entry (spec L136).
   */
  async announce(
    transaction: DatabaseTransaction,
    notification: Omit<RecordChangeNotification, 'occurredAt'> & { readonly occurredAt: Date },
  ): Promise<void> {
    await this.announcer.announce(transaction, {
      ...notification,
      occurredAt: notification.occurredAt.toISOString(),
    });
  }

  /**
   * Notes a record's Deletion: the timeline keeps only that a record was deleted, and the
   * notification, which carries ids alone, lets what derives from the record let it go.
   */
  async noteDeletion(transaction: DatabaseTransaction, deletion: TimelineDeletion): Promise<void> {
    await this.timeline.noteDeletion(transaction, deletion);
    await this.announcer.announce(transaction, {
      workspaceId: deletion.workspaceId,
      recordId: deletion.recordId,
      action: 'deleted',
      occurredAt: deletion.occurredAt.toISOString(),
    });
  }
}
