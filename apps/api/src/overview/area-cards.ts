import { Injectable } from '@nestjs/common';
import type { LifeModule, SetAreaCardsRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';

/** How a user arranged their area cards in a workspace: the areas they named, in order. */
export type AreaArrangement = SetAreaCardsRequest['areas'];

/** What each user chose for their own Overview: which area cards show, and in what order. */
@Injectable()
export class AreaCards {
  constructor(private readonly database: ScopedDatabase) {}

  /** The user's arrangement inside the caller's transaction, first card first. */
  async arrangementOf(
    transaction: DatabaseTransaction,
    { workspaceId, userId }: WorkspaceAccess,
  ): Promise<AreaArrangement> {
    const cards = await transaction.overviewAreaCard.findMany({
      where: { workspaceId, userId },
      orderBy: { position: 'asc' },
      select: { module: true, isHidden: true },
    });
    return cards;
  }

  /** Replaces the user's arrangement; the areas they leave out go back to their default place. */
  async arrange(access: WorkspaceAccess, areas: AreaArrangement): Promise<AreaArrangement> {
    const { workspaceId, userId } = access;
    await this.database.$scopedTransaction(access, async (transaction) => {
      await transaction.overviewAreaCard.deleteMany({ where: { workspaceId, userId } });
      await transaction.overviewAreaCard.createMany({
        data: areas.map(({ module, isHidden }, position) => ({
          workspaceId,
          userId,
          module: module satisfies LifeModule,
          position,
          isHidden,
        })),
      });
    });
    return areas;
  }
}
