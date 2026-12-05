import { Injectable } from '@nestjs/common';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordsChangedSince } from './errors/records-changed-since.js';

/**
 * Takes records away that nobody has touched since they were made, so undoing a batch of new
 * records never loses the user's later work (trust & control). A record is touched once it has
 * a change on the Activity Timeline, a link or a file; the records a batch made have none of
 * these, as the batch has the one entry. Nothing is removed unless every record is untouched.
 */
@Injectable()
export class UntouchedRecordRemoval {
  async remove(
    transaction: DatabaseTransaction,
    access: Pick<WorkspaceAccess, 'workspaceId'>,
    recordIds: readonly string[],
  ): Promise<void> {
    const { workspaceId } = access;
    const ids = [...recordIds];
    const [changes, links, files] = await Promise.all([
      transaction.activityEntry.count({ where: { workspaceId, recordId: { in: ids } } }),
      transaction.link.count({
        where: { workspaceId, OR: [{ fromRecordId: { in: ids } }, { toRecordId: { in: ids } }] },
      }),
      transaction.storedFile.count({ where: { workspaceId, recordId: { in: ids } } }),
    ]);
    if (changes + links + files > 0) {
      throw new RecordsChangedSince(
        'Some of these records have been changed since they were made.',
      );
    }
    await transaction.record.deleteMany({ where: { workspaceId, id: { in: ids } } });
  }
}
