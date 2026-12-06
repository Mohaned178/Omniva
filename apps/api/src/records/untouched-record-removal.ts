import { Injectable } from '@nestjs/common';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { RecordsChangedSince } from './errors/records-changed-since.js';

/**
 * Takes records away that nobody has touched since they were made, so undoing a batch of new
 * records never loses the user's later work (trust & control). A record is touched once it has
 * a change on the Activity Timeline, which a link or an attached file also writes; the records a
 * batch made have none, as the batch has the one entry. Nothing is removed unless every record
 * is untouched. What derives from a record (Key dates, links) goes with it.
 */
@Injectable()
export class UntouchedRecordRemoval {
  constructor(
    private readonly timeline: ActivityTimeline,
    private readonly productEvents: ProductEvents,
  ) {}

  async remove(
    transaction: DatabaseTransaction,
    access: Pick<WorkspaceAccess, 'workspaceId' | 'userId'>,
    recordIds: readonly string[],
  ): Promise<void> {
    const { workspaceId } = access;
    if (await this.timeline.hasChangesAmong(transaction, workspaceId, recordIds)) {
      throw new RecordsChangedSince(
        'Some of these records have been changed since they were made.',
      );
    }
    await transaction.record.deleteMany({ where: { workspaceId, id: { in: [...recordIds] } } });
    await this.productEvents.note(
      transaction,
      ...recordIds.map((subjectId) => ({
        name: 'record-removed' as const,
        userId: access.userId,
        subjectId,
      })),
    );
  }
}
