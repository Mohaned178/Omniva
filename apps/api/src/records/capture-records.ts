import { Injectable } from '@nestjs/common';
import type { CreateRecordRequest, LinkedRecord, RecordView, Relationship } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { LINKED_RECORD_SELECT } from './links/linked-record-select.js';
import { RecordLinks } from './links/record-links.js';
import { RecordChanges } from './record-changes.js';

/**
 * Records core's interface for Capture & Ingestion: naming the records a Capture points at and
 * making the record a Capture is sorted into, inside the caller's scoped transaction so the
 * sorting commits or fails as one.
 */
@Injectable()
export class CaptureRecords {
  constructor(
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
  ) {}

  /** The records of the workspace among those asked for, by id; a record elsewhere is left out. */
  async named(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordIds: readonly string[],
  ): Promise<ReadonlyMap<string, LinkedRecord>> {
    const records = await transaction.record.findMany({
      where: { workspaceId, id: { in: [...recordIds] } },
      select: LINKED_RECORD_SELECT,
    });
    return new Map(records.map((record) => [record.id, record]));
  }

  /** The record with this id in the workspace, or RecordNotFound. */
  async require(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    recordId: string,
  ): Promise<LinkedRecord> {
    const record = (await this.named(transaction, access.workspaceId, [recordId])).get(recordId);
    if (!record) throw new RecordNotFound('No such record.');
    return record;
  }

  /** Whether the record is a Plan, which the things sorted into it are part of. */
  async isPlan(
    transaction: DatabaseTransaction,
    workspaceId: string,
    recordId: string,
  ): Promise<boolean> {
    const plan = await transaction.record.findFirst({
      where: { id: recordId, workspaceId, block: 'plan' },
      select: { id: true },
    });
    return plan !== null;
  }

  create(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    request: CreateRecordRequest,
  ): Promise<RecordView> {
    return this.changes.createIn(transaction, access, request);
  }

  async link(
    transaction: DatabaseTransaction,
    access: WorkspaceAccess,
    link: {
      readonly fromRecordId: string;
      readonly toRecordId: string;
      readonly relationship: Relationship;
    },
  ): Promise<void> {
    await this.links.createIn(transaction, access, link.fromRecordId, {
      toRecordId: link.toRecordId,
      relationship: link.relationship,
    });
  }
}
