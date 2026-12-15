import { Injectable } from '@nestjs/common';
import { isRoleAtLeast, normalizedTag } from '@omniva/domain-rules';
import type { LifeModule, RecordHistory, RecordListQuery, RecordView } from '@omniva/schemas';
import { UNDO_MINIMUM_ROLE } from '../automation/undo-minimum-role.js';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordViews } from './record-views.js';
import { STORED_RECORD_SELECT, storedRecordOf } from './stored-record.js';
import { TypeCatalog } from './type-catalog.js';
import { UndoableAutomaticChanges } from './undoable-automatic-changes.js';

/** The records a module shows: those at home in it and those of Types it also shows. */
function recordsShownIn(module: LifeModule, types: TypeCatalog) {
  return [{ homeModule: module }, { typeKey: { in: [...types.keysShownIn(module)] } }];
}

/** A member finding records in their workspace. */
@Injectable()
export class RecordLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly timeline: ActivityTimeline,
    private readonly types: TypeCatalog,
    private readonly views: RecordViews,
    private readonly undoable: UndoableAutomaticChanges,
  ) {}

  /**
   * The records the module shows, newest first: those whose home it is and those of Types it
   * also shows (never copies: one record, listed wherever it is relevant). Without a module,
   * those of every module; with a tag, only the records carrying it.
   */
  async list(access: WorkspaceAccess, query: RecordListQuery): Promise<readonly RecordView[]> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const records = await transaction.record.findMany({
        where: {
          workspaceId: access.workspaceId,
          ...(query.module !== undefined && { OR: recordsShownIn(query.module, this.types) }),
          ...(query.tag !== undefined && { tags: { has: normalizedTag(query.tag) } }),
          isArchived: query.archived,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: STORED_RECORD_SELECT,
      });
      return this.views.allOf(transaction, access.workspaceId, records);
    });
  }

  /** The record's own changes on the Activity Timeline, oldest first. */
  async history(access: WorkspaceAccess, recordId: string): Promise<RecordHistory> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const stored = await storedRecordOf(transaction, access, recordId);
      const entries = await this.timeline.entriesFor(transaction, access.workspaceId, recordId);
      const undoable = isRoleAtLeast(access.role, UNDO_MINIMUM_ROLE)
        ? await this.undoable.among(
            transaction,
            access.workspaceId,
            await this.views.of(transaction, access.workspaceId, stored),
            entries.flatMap(({ automaticChangeId }) => automaticChangeId ?? []),
          )
        : new Set<string>();
      return {
        entries: entries.map((entry) => ({
          ...entry,
          // The user's own undo of a change is never undone in its turn.
          isUndoable:
            entry.action !== 'undone' &&
            entry.automaticChangeId !== null &&
            undoable.has(entry.automaticChangeId),
        })),
      };
    });
  }

  async get(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) =>
      this.views.of(
        transaction,
        access.workspaceId,
        await storedRecordOf(transaction, access, recordId),
      ),
    );
  }
}
