import { Injectable } from '@nestjs/common';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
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
  constructor(private readonly timeline: ActivityTimeline) {}

  /** Whether `remove` would take all of these records away: none has a change since it was made. */
  async areUntouched(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<boolean> {
    return !(await this.timeline.hasChangesAmong(transaction, workspaceId, recordIds));
  }

  async remove(
    transaction: DatabaseTransaction,
    access: Pick<WorkspaceAccess, 'workspaceId'>,
    recordIds: readonly string[],
  ): Promise<void> {
    const { workspaceId } = access;
    if (!(await this.areUntouched(transaction, workspaceId, recordIds))) {
      throw new RecordsChangedSince(
        'Some of these records have been changed since they were made.',
      );
    }
    await transaction.record.deleteMany({ where: { workspaceId, id: { in: [...recordIds] } } });
  }
}
