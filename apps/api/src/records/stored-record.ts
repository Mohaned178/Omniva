import {
  CustomFieldsSchema,
  RecordTagsSchema,
  ReminderRuleSchema,
  type RecordFields,
  type RecordView,
  type ReminderRule,
} from '@omniva/schemas';
import { z } from 'zod';
import type { Prisma } from '../generated/prisma/client.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { RecordNotFound } from './errors/record-not-found.js';
import { keptRecurrenceOf, recurrenceViewOf } from './recurrence/kept-recurrence.js';

/** The columns a record is shown and changed from. */
export const STORED_RECORD_SELECT = {
  id: true,
  block: true,
  typeKey: true,
  title: true,
  homeModule: true,
  lifecycleState: true,
  isArchived: true,
  fields: true,
  sealedFields: true,
  tags: true,
  customFields: true,
  reminderRules: true,
  recurrenceRule: true,
  recurrenceStartsOn: true,
  isAutoRenewing: true,
  coverFileId: true,
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.RecordSelect;

export type StoredRecord = Prisma.RecordGetPayload<{ select: typeof STORED_RECORD_SELECT }>;

/**
 * The record with this id in the access's workspace, inside the caller's scoped transaction.
 * The query names the workspace itself as well as relying on row-level security (ADR 0009).
 */
export async function storedRecordOf(
  transaction: DatabaseTransaction,
  access: Pick<WorkspaceAccess, 'workspaceId'>,
  recordId: string,
): Promise<StoredRecord> {
  const record = await transaction.record.findFirst({
    where: { id: recordId, workspaceId: access.workspaceId },
    select: STORED_RECORD_SELECT,
  });
  if (!record) throw new RecordNotFound('No such record.');
  return record;
}

const ReminderRulesColumnSchema = z.array(ReminderRuleSchema);

/** The record's own reminder rules. */
export function reminderRulesOf(
  record: Pick<StoredRecord, 'reminderRules'>,
): readonly ReminderRule[] {
  return ReminderRulesColumnSchema.parse(record.reminderRules);
}

/**
 * A stored record as the API shows it, with the fields it is shown with: its Sensitive fields
 * are not in the stored ones, so they come opened from RecordViews.
 */
export function toRecordView(record: StoredRecord, fields: RecordFields): RecordView {
  return {
    id: record.id,
    typeKey: record.typeKey,
    title: record.title,
    homeModule: record.homeModule,
    lifecycleState: record.lifecycleState,
    isArchived: record.isArchived,
    fields,
    tags: RecordTagsSchema.parse(record.tags),
    customFields: CustomFieldsSchema.parse(record.customFields),
    reminderRules: [...reminderRulesOf(record)],
    recurrence: recurrenceViewOf(keptRecurrenceOf(record)),
    coverFileId: record.coverFileId,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
