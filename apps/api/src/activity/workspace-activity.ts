import { Injectable } from '@nestjs/common';
import type { WorkspaceActivity } from '@omniva/schemas';
import { ActivityTimeline } from '../history/activity-timeline.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { RecordSummaries } from '../records/record-summaries.js';

/**
 * The workspace's Activity Timeline as a member reads it (spec K132): History's entries, each
 * pointing at its record, whose title is read as it is now. Reading records nothing (spec K135).
 */
@Injectable()
export class WorkspaceActivityView {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly timeline: ActivityTimeline,
    private readonly summaries: RecordSummaries,
  ) {}

  async latest(access: WorkspaceAccess, limit: number): Promise<WorkspaceActivity> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      const changes = await this.timeline.page(transaction, access.workspaceId, limit);
      const titles = await this.summaries.titlesOf(
        transaction,
        access.workspaceId,
        changes.map(({ recordId }) => recordId),
      );
      return {
        entries: changes.flatMap(({ occurredAt, recordId, ...change }) => {
          const recordTitle = titles.get(recordId);
          if (recordTitle === undefined) return [];
          return [{ ...change, recordId, recordTitle, occurredAt: occurredAt.toISOString() }];
        }),
      };
    });
  }
}
