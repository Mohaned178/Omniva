import { Injectable } from '@nestjs/common';
import type {
  Block,
  CreateLinkRequest,
  LifecycleState,
  LinkView,
  RecordLinks as RecordLinksView,
} from '@omniva/schemas';
import type { Prisma } from '../../generated/prisma/client.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import type { DatabaseTransaction } from '../../platform/database/database-transaction.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { ProductEvents } from '../../platform/measurement/product-events.js';
import { LinkNotFound } from '../errors/link-not-found.js';
import { LinkToItself } from '../errors/link-to-itself.js';
import { PERSON_TYPE_KEY } from '../person-type.js';
import { RecordChangeLog } from '../record-change-log.js';
import { TypeCatalog } from '../type-catalog.js';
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

/** A record linked to another, with the state it is in. */
export interface LinkedRecordInState {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly lifecycleState: LifecycleState | null;
}

const LINKED_IN_STATE_SELECT = {
  ...LINKED_RECORD_SELECT,
  block: true,
  lifecycleState: true,
} as const satisfies Prisma.RecordSelect;

/** A member linking records of their workspace, and seeing every link from either side. */
@Injectable()
export class RecordLinks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changeLog: RecordChangeLog,
    private readonly clock: Clock,
    private readonly catalog: TypeCatalog,
    private readonly productEvents: ProductEvents,
  ) {}

  /** Every link of the record, whichever end it is, oldest first. */
  async list(access: WorkspaceAccess, recordId: string): Promise<RecordLinksView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.listIn(transaction, access, recordId),
    );
  }

  /** As `list`, inside the caller's transaction. */
  async listIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<RecordLinksView> {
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
  }

  /** The records of one building block linked to the record, whichever end they are, once each. */
  async linkedOfBlockIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    block: Block,
  ): Promise<readonly LinkedRecordInState[]> {
    await storedRecordOf(transaction, access, recordId);
    const links = await transaction.link.findMany({
      where: {
        workspaceId: access.workspaceId,
        OR: [
          { fromRecordId: recordId, to: { block } },
          { toRecordId: recordId, from: { block } },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        fromRecordId: true,
        from: { select: LINKED_IN_STATE_SELECT },
        to: { select: LINKED_IN_STATE_SELECT },
      },
    });
    const others = links.map((link) => (link.fromRecordId === recordId ? link.to : link.from));
    return others
      .filter(({ id }, index) => others.findIndex((other) => other.id === id) === index)
      .map(({ id, title, typeKey, lifecycleState }) => ({ id, title, typeKey, lifecycleState }));
  }

  /**
   * Links the record to another of the same workspace. Making a link that already exists
   * changes nothing and notes nothing, so retrying is safe (CODING_STANDARDS §8).
   */
  async create(
    access: WorkspaceAccess,
    recordId: string,
    request: CreateLinkRequest,
  ): Promise<LinkView> {
    return this.database.$scopedTransaction(access, (transaction) =>
      this.createIn(transaction, access, recordId, request),
    );
  }

  /** As `create`, inside the caller's transaction, so it is saved with what else the caller does. */
  async createIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    { toRecordId, relationship }: CreateLinkRequest,
  ): Promise<LinkView> {
    if (toRecordId === recordId) throw new LinkToItself('A record cannot be linked to itself.');
    // Both ends are looked up in the workspace, so a record elsewhere is simply not found.
    const from = await storedRecordOf(transaction, access, recordId);
    const to = await storedRecordOf(transaction, access, toRecordId);
    if (this.isHolderChange(from.typeKey, to.typeKey, relationship)) {
      await this.releaseOtherHolders(transaction, access, recordId, toRecordId);
    }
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

  /** Setting the Holder of an Identity document: it involves one Person (GLOSSARY.md, Holder). */
  private isHolderChange(fromTypeKey: string, toTypeKey: string, relationship: string): boolean {
    return (
      relationship === 'involves' &&
      toTypeKey === PERSON_TYPE_KEY &&
      this.catalog.find(fromTypeKey)?.hasHolder === true
    );
  }

  /** A new Holder replaces the old: the record's other `involves` links to a Person go. */
  private async releaseOtherHolders(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
    holderId: string,
  ): Promise<void> {
    const others = await transaction.link.findMany({
      where: {
        workspaceId: access.workspaceId,
        fromRecordId: recordId,
        relationship: 'involves',
        toRecordId: { not: holderId },
        to: { typeKey: PERSON_TYPE_KEY },
      },
      select: LINK_SELECT,
    });
    for (const old of others) {
      await transaction.link.delete({ where: { id: old.id } });
      await this.note(transaction, access, 'unlinked', old);
    }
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

  /**
   * Removes every link of the record inside the caller's transaction, as its Deletion does
   * (GLOSSARY.md): the records at the other ends stay, each noting the unlinking.
   */
  async removeEveryLinkOfIn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<void> {
    const links = await transaction.link.findMany({
      where: {
        workspaceId: access.workspaceId,
        OR: [{ fromRecordId: recordId }, { toRecordId: recordId }],
      },
      select: LINK_SELECT,
    });
    await transaction.link.deleteMany({ where: { id: { in: links.map(({ id }) => id) } } });
    const others = links.map((link) => (link.fromRecordId === recordId ? link.to : link.from));
    await this.noteOn(transaction, access, 'unlinked', others);
    await this.measure(transaction, access, 'unlinked', links);
  }

  /** Notes the change on both records' timelines, inside the change's own transaction. */
  private async note(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    action: 'linked' | 'unlinked',
    link: StoredLink,
  ): Promise<void> {
    await this.noteOn(transaction, access, action, [link.from, link.to]);
    await this.measure(transaction, access, action, [link]);
  }

  /** Notes the links made or removed as Product events, by the records at their ends (M8). */
  private async measure(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    action: 'linked' | 'unlinked',
    links: readonly StoredLink[],
  ): Promise<void> {
    await this.productEvents.note(
      transaction,
      ...links.map((link) => ({
        name: action === 'linked' ? ('link-added' as const) : ('link-removed' as const),
        userId: access.userId,
        recordId: link.from.id,
        otherRecordId: link.to.id,
      })),
    );
  }

  private async noteOn(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    action: 'linked' | 'unlinked',
    records: readonly { readonly id: string }[],
  ): Promise<void> {
    const occurredAt = this.clock.now();
    for (const { id: recordId } of records) {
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
