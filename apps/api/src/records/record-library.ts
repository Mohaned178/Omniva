import { Injectable } from '@nestjs/common';
import { normalizedTags } from '@omniva/domain-rules';
import type { LifeModule, RecordHistory, RecordListQuery, RecordView } from '@omniva/schemas';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { STORED_RECORD_SELECT, storedRecordOf, toRecordView } from './stored-record.js';
import { TypeCatalog } from './type-catalog.js';

/** The records a module shows: those at home in it and those of Types it also shows. */
function modulesShowing(module: LifeModule, types: TypeCatalog) {
  return [{ homeModule: module }, { typeKey: { in: [...types.keysShownIn(module)] } }];
}

/** A member finding records in their workspace. */
@Injectable()
export class RecordLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly timeline: ActivityTimeline,
    private readonly types: TypeCatalog,
  ) {}

  /**
   * The records the module shows, newest first: those whose home it is and those of Types it
   * also shows (never copies: one record, listed wherever it is relevant). Without a module,
   * those of every module; with a tag, only the records carrying it.
   */
  async list(access: WorkspaceAccess, query: RecordListQuery): Promise<readonly RecordView[]> {
    const records = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.record.findMany({
        where: {
          workspaceId: access.workspaceId,
          ...(query.module !== undefined && { OR: modulesShowing(query.module, this.types) }),
          ...(query.tag !== undefined && { tags: { has: normalizedTags([query.tag])[0] ?? '' } }),
          isArchived: query.archived,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: STORED_RECORD_SELECT,
      }),
    );
    return records.map(toRecordView);
  }

  /** The record's own changes on the Activity Timeline, oldest first. */
  async history(access: WorkspaceAccess, recordId: string): Promise<RecordHistory> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await storedRecordOf(transaction, access, recordId);
      const entries = await this.timeline.entriesFor(transaction, access.workspaceId, recordId);
      return { entries: [...entries] };
    });
  }

  async get(access: WorkspaceAccess, recordId: string): Promise<RecordView> {
    const record = await this.database.$scopedTransaction(access, (transaction) =>
      storedRecordOf(transaction, access, recordId),
    );
    return toRecordView(record);
  }
}
