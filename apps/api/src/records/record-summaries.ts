import { Injectable } from '@nestjs/common';
import type { LifeModule } from '@omniva/schemas';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** How many records in use an area holds. */
export interface AreaUsage {
  readonly module: LifeModule;
  readonly recordCount: number;
}

/**
 * Records core's interface for the Overview: what the workspace holds, in counts and titles,
 * inside the caller's scoped transaction.
 */
@Injectable()
export class RecordSummaries {
  /**
   * The areas the workspace has used: those that are home to a record in use. A member's own
   * Person record is made for them, not by them, so it does not count as using Social.
   */
  async areaUsage(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<readonly AreaUsage[]> {
    const groups = await transaction.record.groupBy({
      by: ['homeModule'],
      where: { workspaceId, isArchived: false, member: { is: null } },
      _count: { _all: true },
    });
    return groups.map(({ homeModule, _count }) => ({
      module: homeModule,
      recordCount: _count._all,
    }));
  }

  /** The titles of the records of a Type in use, which the archive has not put away. */
  async titlesOfType(
    transaction: DatabaseTransaction,
    workspaceId: string,
    typeKey: string,
  ): Promise<readonly string[]> {
    const records = await transaction.record.findMany({
      where: { workspaceId, typeKey, isArchived: false },
      select: { title: true },
    });
    return records.map(({ title }) => title);
  }

  /**
   * The titles of the records asked for, by id, leaving out a member's own Person record: the
   * user did not make it, so it is not among the changes they made.
   */
  async titlesOf(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<ReadonlyMap<string, string>> {
    const records = await transaction.record.findMany({
      where: { workspaceId, id: { in: [...recordIds] }, member: { is: null } },
      select: { id: true, title: true },
    });
    return new Map(records.map(({ id, title }) => [id, title]));
  }
}
