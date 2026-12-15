import { Injectable } from '@nestjs/common';
import type { FindDateTask, FindDateTaskRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { InvalidInput } from '../../platform/http/invalid-input.js';
import { FindTaskMarkers } from '../../records/find-task-markers.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordLinks } from '../../records/links/record-links.js';
import { RecordLookup } from '../../records/record-lookup.js';
import { WorkspaceTypes } from '../../records/workspace-types.js';
import { TASK_TYPE_KEY } from './productivity-pack.js';

/**
 * The optional Task to find a missing Key date (spec D44, story 44). Asking again while that
 * Task is still open returns it instead of making another, so a second click, or a second
 * device, never makes a duplicate. The Task and its link are made in one transaction.
 */
@Injectable()
export class FindDateTasks {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
    private readonly lookup: RecordLookup,
    private readonly markers: FindTaskMarkers,
    private readonly types: WorkspaceTypes,
  ) {}

  /** The open Task finding the date, made first if there is none. */
  async openFor(
    access: WorkspaceAccess,
    { recordId, fieldKey, title }: FindDateTaskRequest,
  ): Promise<FindDateTask> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      // Locked, so two asks at once cannot both find there is none and each make one.
      const { record } = await this.lookup.lockedInTransaction(transaction, access, recordId);
      const type = await this.types.find(transaction, access.workspaceId, record.typeKey);
      if (!type?.keyDateFields.includes(fieldKey)) {
        throw new InvalidInput('Invalid fields: fieldKey');
      }
      const date = { recordId, fieldKey };
      const existingId = await this.markers.openTaskFinding(transaction, access.workspaceId, date);
      if (existingId !== undefined) {
        const existing = await this.lookup.inTransaction(transaction, access, existingId);
        return { task: existing.record, isNew: false };
      }
      const task = await this.changes.createIn(transaction, access, {
        typeKey: TASK_TYPE_KEY,
        title,
        fields: {},
      });
      await this.markers.mark(transaction, task.id, date);
      await this.links.createIn(transaction, access, task.id, {
        relationship: 'related_to',
        toRecordId: recordId,
      });
      return { task, isNew: true };
    });
  }
}
