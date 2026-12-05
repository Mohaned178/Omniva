import { Injectable } from '@nestjs/common';
import type { RecordView, TrackClaimRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordLinks } from '../../records/links/record-links.js';
import { RecordChanges } from '../../records/record-changes.js';
import { ItemRecords } from './item-records.js';

const TASK_TYPE_KEY = 'task';
/** What marks a Task as a claim (GLOSSARY.md, Claim): there is no Type of its own for one. */
const CLAIM_TAG = 'claim';

/** A member tracking a warranty or insurance claim for an Item (spec H2 100). */
@Injectable()
export class ClaimLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly links: RecordLinks,
    private readonly items: ItemRecords,
  ) {}

  /** Makes the Task and links it to the Item, saved together. Omniva never files the claim. */
  async track(
    access: WorkspaceAccess,
    itemId: string,
    { title, referenceNumber, notes, followUpOn }: TrackClaimRequest,
  ): Promise<RecordView> {
    return this.database.$scopedTransaction(access, async (transaction) => {
      await this.items.itemIn(transaction, access, itemId);
      const details = notesOf(referenceNumber, notes);
      const task = await this.changes.createIn(transaction, access, {
        typeKey: TASK_TYPE_KEY,
        title,
        tags: [CLAIM_TAG],
        fields: {
          ...(details !== undefined && { details }),
          ...(followUpOn !== undefined && { dueOn: followUpOn }),
        },
      });
      await this.links.createIn(transaction, access, task.id, {
        toRecordId: itemId,
        relationship: 'related_to',
      });
      return task;
    });
  }
}

/** The Task's notes: the reference number first, so it is the first thing the user sees. */
function notesOf(
  referenceNumber: string | undefined,
  notes: string | undefined,
): string | undefined {
  const lines = [
    ...(referenceNumber === undefined ? [] : [`Reference number: ${referenceNumber}`]),
    ...(notes === undefined ? [] : [notes]),
  ];
  return lines.length === 0 ? undefined : lines.join('\n\n');
}
