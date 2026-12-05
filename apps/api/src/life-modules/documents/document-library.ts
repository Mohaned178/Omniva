import { Injectable } from '@nestjs/common';
import { calendarDateIn } from '@omniva/domain-rules';
import type { DocumentListQuery, RecordList } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { Clock } from '../../platform/clock/clock.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { DocumentRecords } from '../../records/document-records.js';
import { WorkspaceNotificationTimes } from '../../workspaces/workspace-notification-times.js';

/** A member finding their workspace's Documents by what they are, not where they are filed. */
@Injectable()
export class DocumentLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly documents: DocumentRecords,
    private readonly notificationTimes: WorkspaceNotificationTimes,
    private readonly clock: Clock,
  ) {}

  async list(access: WorkspaceAccess, query: DocumentListQuery): Promise<RecordList> {
    const { timeZone } = await this.notificationTimes.of(access.workspaceId);
    const today = calendarDateIn(this.clock.now(), timeZone);
    const records = await this.database.$scopedTransaction(access, (transaction) =>
      this.documents.list(transaction, access.workspaceId, query, today),
    );
    return { records: [...records] };
  }
}
