import { Injectable } from '@nestjs/common';
import {
  SearchQuerySchema,
  type SaveSmartViewRequest,
  type SmartView,
  type SmartViews as SmartViewList,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { SmartViewNotFound } from './errors/smart-view-not-found.js';

const SMART_VIEW_SELECT = { id: true, name: true, query: true } as const;

/** The searches a member saved to run again by name, which are their own (GLOSSARY.md, Smart view). */
@Injectable()
export class SmartViews {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly clock: Clock,
  ) {}

  /** The member's smart views in this workspace, oldest first. */
  async list(access: WorkspaceAccess): Promise<SmartViewList> {
    const { workspaceId, userId } = access;
    const views = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.smartView.findMany({
        where: { workspaceId, userId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: SMART_VIEW_SELECT,
      }),
    );
    return { views: views.map(shown) };
  }

  async save(access: WorkspaceAccess, request: SaveSmartViewRequest): Promise<SmartView> {
    const { workspaceId, userId } = access;
    const view = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.smartView.create({
        data: {
          workspaceId,
          userId,
          name: request.name,
          query: request.query,
          createdAt: this.clock.now(),
        },
        select: SMART_VIEW_SELECT,
      }),
    );
    return shown(view);
  }

  /** Fails with SmartViewNotFound for a view that is another member's, or in another workspace. */
  async remove(access: WorkspaceAccess, viewId: string): Promise<void> {
    const { workspaceId, userId } = access;
    await this.database.$scopedTransaction(access, async (transaction) => {
      const { count } = await transaction.smartView.deleteMany({
        where: { id: viewId, workspaceId, userId },
      });
      if (count === 0) throw new SmartViewNotFound('No such smart view.');
    });
  }
}

function shown(view: { id: string; name: string; query: unknown }): SmartView {
  return { id: view.id, name: view.name, query: SearchQuerySchema.parse(view.query) };
}
