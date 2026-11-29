import {
  CustomFieldsSchema,
  RecordFieldsSchema,
  RecordTagsSchema,
  ReminderRuleSchema,
  type RecordView,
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
  tags: true,
  customFields: true,
  reminderRules: true,
  recurrenceRule: true,
  recurrenceStartsOn: true,
  isAutoRenewing: true,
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

/** A stored record as the API shows it. */
export function toRecordView(record: StoredRecord): RecordView {
  return {
    id: record.id,
    typeKey: record.typeKey,
    title: record.title,
    homeModule: record.homeModule,
    lifecycleState: record.lifecycleState,
    isArchived: record.isArchived,
    // Written only after validation against the Type, but JSON comes back untyped (§4).
    fields: RecordFieldsSchema.parse(record.fields),
    tags: RecordTagsSchema.parse(record.tags),
    customFields: CustomFieldsSchema.parse(record.customFields),
    reminderRules: ReminderRulesColumnSchema.parse(record.reminderRules),
    recurrence: recurrenceViewOf(keptRecurrenceOf(record)),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
