import { Injectable } from '@nestjs/common';
import { COVERS, LOCATED_AT, type CoverLink } from '@omniva/domain-rules';
import type { LifecycleState } from '@omniva/schemas';
import type { Prisma } from '../generated/prisma/client.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';

/** A record at the end of a cover Link, with what is needed to say whether it gives cover. */
export interface CoverRecord {
  readonly id: string;
  readonly title: string;
  readonly typeKey: string;
  readonly lifecycleState: LifecycleState | null;
  readonly isArchived: boolean;
}

/** The Links that decide what covers one record, and the records at their ends. */
export interface CoverNeighbourhood {
  readonly links: readonly CoverLink[];
  readonly records: ReadonlyMap<string, CoverRecord>;
}

const COVER_RECORD_SELECT = {
  id: true,
  title: true,
  typeKey: true,
  lifecycleState: true,
  isArchived: true,
} as const;

/**
 * Records core's interface for Insights & Inferred connections: the *covers* and *located at*
 * Links around a record, inside the caller's scoped transaction. It reads; what the Links mean
 * is the rules' to decide.
 */
@Injectable()
export class CoverRecords {
  /**
   * What covers the record directly, where it is located, and what covers those places, oldest
   * Link first. A record of another workspace is simply not found.
   */
  async around(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<CoverNeighbourhood> {
    const found = await transaction.record.findFirst({
      where: { id: recordId, workspaceId },
      select: { id: true },
    });
    if (found === null) throw new RecordNotFound('No such record.');
    const own = await this.linksOf(transaction, workspaceId, {
      OR: [
        { relationship: COVERS, toRecordId: recordId },
        { relationship: LOCATED_AT, fromRecordId: recordId },
      ],
    });
    const placeIds = own
      .filter(({ relationship }) => relationship === LOCATED_AT)
      .map(({ toRecordId }) => toRecordId);
    const coveringPlaces = await this.linksOf(transaction, workspaceId, {
      relationship: COVERS,
      toRecordId: { in: placeIds },
    });
    const links = [...own, ...coveringPlaces];
    const records = await transaction.record.findMany({
      where: {
        workspaceId,
        id: { in: links.flatMap(({ fromRecordId, toRecordId }) => [fromRecordId, toRecordId]) },
      },
      select: COVER_RECORD_SELECT,
    });
    return { links, records: new Map(records.map((record) => [record.id, record])) };
  }

  private linksOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    where: Prisma.LinkWhereInput,
  ): Promise<readonly CoverLink[]> {
    return transaction.link.findMany({
      where: { workspaceId, ...where },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { fromRecordId: true, toRecordId: true, relationship: true },
    });
  }
}
