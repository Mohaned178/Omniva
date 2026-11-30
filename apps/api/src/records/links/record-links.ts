import { Injectable } from '@nestjs/common';
import type { CreateLinkRequest, LinkView, RecordLinks as RecordLinksView } from '@omniva/schemas';
import type { Prisma } from '../../generated/prisma/client.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { LinkNotFound } from '../errors/link-not-found.js';
import { LinkToItself } from '../errors/link-to-itself.js';
import { RecordChangeLog } from '../record-change-log.js';
import { storedRecordOf } from '../stored-record.js';
import { LINKED_RECORD_SELECT } from './linked-record-select.js';

const LINK_SELECT = {
  id: true,
  fromRecordId: true,
  relationship: true,
  from: { select: LINKED_RECORD_SELECT },
  to: { select: LINKED_RECORD_SELECT },
} as const satisfies Prisma.LinkSelect;

type StoredLink = Prisma.LinkGetPayload<{ select: typeof LINK_SELECT }>;

/** A member linking records of their workspace, and seeing every link from either side. */
@Injectable()
export class RecordLinks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changeLog: RecordChangeLog,
    private readonly clock: Clock,
  ) {}

  /** Every link of the record, whichever end it is, oldest first. */
  async list(access: WorkspaceAccess, recordId: string): Promise<RecordLinksView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await storedRecordOf(transaction, access, recordId);
      const links = await transaction.link.findMany({
        where: {
          workspaceId: access.workspaceId,
          OR: [{ fromRecordId: recordId }, { toRecordId: recordId }],
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: LINK_SELECT,
      });
      return { links: links.map((link) => viewFrom(link, recordId)) };
    });
  }

  /**
   * Links the record to another of the same workspace. Making a link that already exists
   * changes nothing and notes nothing, so retrying is safe (CODING_STANDARDS §8).
   */
  async create(
    access: WorkspaceAccess,
    recordId: string,
    { toRecordId, relationship }: CreateLinkRequest,
  ): Promise<LinkView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.createWithin(transaction, access, recordId, { toRecordId, relationship }),
    );
  }

  /** Makes the link inside the caller's transaction, so it commits or fails with the caller's work. */
  async createWithin(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    { toRecordId, relationship }: CreateLinkRequest,
  ): Promise<LinkView> {
    if (toRecordId === recordId) throw new LinkToItself('A record cannot be linked to itself.');
    // Both ends are looked up in the workspace, so a record elsewhere is simply not found.
    await storedRecordOf(transaction, access, recordId);
    await storedRecordOf(transaction, access, toRecordId);
    const ends = { workspaceId: access.workspaceId, fromRecordId: recordId, toRecordId };
    const made = await transaction.link.createManyAndReturn({
      data: [{ ...ends, relationship }],
      skipDuplicates: true,
      select: { id: true },
    });
    const link = await transaction.link.findFirstOrThrow({
      where: { ...ends, relationship },
      select: LINK_SELECT,
    });
    if (made.length > 0) await this.note(transaction, access, 'linked', link);
    return viewFrom(link, recordId);
  }

  /** Removes a link of the record; both of its records stop showing it. */
  async remove(access: WorkspaceAccess, recordId: string, linkId: string): Promise<void> {
    await this.database.$scopedTransaction(access, async (transaction) => {
      const link = await transaction.link.findFirst({
        where: {
          id: linkId,
          workspaceId: access.workspaceId,
          OR: [{ fromRecordId: recordId }, { toRecordId: recordId }],
        },
        select: LINK_SELECT,
      });
      if (!link) throw new LinkNotFound('No such link.');
      await transaction.link.delete({ where: { id: linkId } });
      await this.note(transaction, access, 'unlinked', link);
    });
  }

  /** Notes the change on both records' timelines, inside the change's own transaction. */
  private async note(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    action: 'linked' | 'unlinked',
    link: StoredLink,
  ): Promise<void> {
    const occurredAt = this.clock.now();
    for (const { id: recordId } of [link.from, link.to]) {
      await this.changeLog.note(transaction, {
        workspaceId: access.workspaceId,
        recordId,
        action,
        actorUserId: access.userId,
        occurredAt,
      });
    }
  }
}

/** The link as the record sees it: the other record, and which way the link runs. */
function viewFrom(link: StoredLink, recordId: string): LinkView {
  const isOutgoing = link.fromRecordId === recordId;
  return {
    id: link.id,
    relationship: link.relationship,
    direction: isOutgoing ? 'outgoing' : 'incoming',
    record: isOutgoing ? link.to : link.from,
  };
}
