import { Injectable } from '@nestjs/common';
import { addCalendarDays, dayNumberOf, lastDayOf, normalizedTag } from '@omniva/domain-rules';
import type { CalendarDate, DocumentListQuery, RecordView } from '@omniva/schemas';
import type { Prisma } from '../generated/prisma/client.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { KeyDateReader } from './key-dates/key-date-reader.js';
import { PERSON_TYPE_KEY } from './person-type.js';
import { STORED_RECORD_SELECT, toRecordView } from './stored-record.js';
import { TypeCatalog } from './type-catalog.js';

/** How many documents the "recently added" view shows. */
export const RECENTLY_ADDED_LIMIT = 20;

/** How soon a valid document's expiry must fall for the "expiring soon" view to show it. */
export const EXPIRING_SOON_DAYS = 90;

/**
 * Records core's interface for the Documents module: finding the records whose block is
 * Document through smart views, inside the caller's scoped transaction.
 */
@Injectable()
export class DocumentRecords {
  constructor(
    private readonly keyDates: KeyDateReader,
    private readonly types: TypeCatalog,
  ) {}

  /**
   * The documents in use that the query asks for. Without a view they are newest first, as
   * with "recently added", which also stops at a handful; "expiring soon" shows the valid
   * documents expiring within the coming weeks, soonest first.
   */
  async list(
    transaction: DatabaseTransaction,
    workspaceId: string,
    query: DocumentListQuery,
    today: CalendarDate,
  ): Promise<readonly RecordView[]> {
    const expiringIds =
      query.view === 'expiring_soon'
        ? await this.expiringSoonIds(transaction, workspaceId, today)
        : undefined;
    const records = await transaction.record.findMany({
      where: {
        workspaceId,
        block: 'document',
        isArchived: false,
        ...(query.typeKey !== undefined && { typeKey: query.typeKey }),
        ...(query.tag !== undefined && { tags: { has: normalizedTag(query.tag) } }),
        ...(expiringIds !== undefined && { id: { in: [...expiringIds] } }),
        ...(query.view === 'without_link' && this.withoutLink()),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...(query.view === 'recently_added' && { take: RECENTLY_ADDED_LIMIT }),
      select: STORED_RECORD_SELECT,
    });
    const views = records.map(toRecordView);
    return expiringIds === undefined ? views : inOrderOf(expiringIds, views);
  }

  /** The valid documents whose expiry falls within the window, soonest first. */
  private async expiringSoonIds(
    transaction: DatabaseTransaction,
    workspaceId: string,
    today: CalendarDate,
  ): Promise<readonly string[]> {
    const dates = await this.keyDates.datedWithin(transaction, workspaceId, {
      to: addCalendarDays(today, EXPIRING_SOON_DAYS),
      block: 'document',
      lifecycleState: 'valid',
    });
    // A date that has passed belongs to the expired, even where the worker has yet to say so.
    const notYetPassed = dates.filter(
      ({ date }) => date !== undefined && dayNumberOf(lastDayOf(date)) >= dayNumberOf(today),
    );
    return [...new Set(notYetPassed.map(({ recordId }) => recordId))];
  }

  /**
   * Linked to no record. A Holder is a Person the document involves, which says whose it is
   * rather than what it belongs to, so it does not count as a link (GLOSSARY.md, Smart view).
   */
  private withoutLink(): Prisma.RecordWhereInput {
    const holderTypeKeys = this.types
      .all()
      .filter(({ hasHolder }) => hasHolder === true)
      .map(({ key }) => key);
    const holderLink = { relationship: 'involves', to: { typeKey: PERSON_TYPE_KEY } } as const;
    return {
      linksTo: { none: {} },
      OR: [
        { typeKey: { in: holderTypeKeys }, linksFrom: { none: { NOT: holderLink } } },
        { typeKey: { notIn: holderTypeKeys }, linksFrom: { none: {} } },
      ],
    };
  }
}

function inOrderOf(ids: readonly string[], views: readonly RecordView[]): readonly RecordView[] {
  const position = new Map(ids.map((id, index) => [id, index]));
  return [...views].sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
}
