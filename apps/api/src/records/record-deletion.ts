import { Injectable } from '@nestjs/common';
import type { DeleteRecordRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { LinksChangedSinceShown } from './errors/links-changed-since-shown.js';
import { MeCannotBeDeleted } from './errors/me-cannot-be-deleted.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { RecordLinks } from './links/record-links.js';
import { lockRecord } from './lock-record.js';
import { isMe } from './is-me.js';
import { RecordChangeLog } from './record-change-log.js';
import { RecordDeletionSteps } from './record-deletion-steps.js';

/**
 * A member deleting a record for good (GLOSSARY.md, Deletion; spec C36, C37; ADR 0004), in
 * one transaction: its links go once the user has seen every one of them, while the records at
 * their other ends stay; other modules take their part (Files queues its bytes for removal,
 * Portability ends the exports made before); the timeline keeps only that a record was deleted;
 * and the record's row goes, taking with it everything in the database that is of it alone.
 * What derives from records, such as search, new exports and the calendar feed, is read from
 * them, so it no longer has it (ADR 0008).
 */
@Injectable()
export class RecordDeletion {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly links: RecordLinks,
    private readonly steps: RecordDeletionSteps,
    private readonly changeLog: RecordChangeLog,
    private readonly clock: Clock,
    private readonly productEvents: ProductEvents,
  ) {}

  async delete(
    access: WorkspaceAccess,
    recordId: string,
    { shownLinkIds }: DeleteRecordRequest,
  ): Promise<void> {
    const { workspaceId } = access;
    await this.database.$scopedTransaction(access, async (transaction) => {
      // Held until the deletion commits, so no change to the record can cross it.
      if ((await lockRecord(transaction, workspaceId, recordId)) === undefined) {
        throw new RecordNotFound('No such record.');
      }
      if (await isMe(transaction, recordId)) throw new MeCannotBeDeleted('Me cannot be deleted.');
      await this.assertLinksShown(transaction, access, recordId, shownLinkIds);
      await this.links.removeEveryLinkOfIn(transaction, access, recordId);
      await this.steps.runAllIn(transaction, { workspaceId, recordId });
      await this.changeLog.noteDeletion(transaction, {
        workspaceId,
        recordId,
        actorUserId: access.userId,
        occurredAt: this.clock.now(),
      });
      await transaction.record.deleteMany({ where: { workspaceId, id: recordId } });
      await this.productEvents.note(transaction, {
        name: 'record-removed',
        userId: access.userId,
        subjectId: recordId,
      });
    });
  }

  /** Nothing goes unseen: the links shown must be exactly the record's links now. */
  private async assertLinksShown(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    shownLinkIds: readonly string[],
  ): Promise<void> {
    const { links } = await this.links.listIn(transaction, access, recordId);
    const shown = new Set(shownLinkIds);
    const isEveryLinkShown = links.length === shown.size && links.every(({ id }) => shown.has(id));
    if (!isEveryLinkShown) {
      throw new LinksChangedSinceShown('The record’s links have changed. Look at them again.');
    }
  }
}
