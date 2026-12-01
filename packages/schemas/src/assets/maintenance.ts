import { z } from 'zod';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { RecordIdSchema } from '../records/record-id.js';
import { RecordSchema } from '../records/record.js';
import { RecordTitleSchema } from '../records/record-title.js';

/** Whether work done to an Item kept it going or put something right (GLOSSARY.md, Maintenance). */
export const MAINTENANCE_KINDS = ['maintenance', 'repair'] as const;
export const MaintenanceKindSchema = z.enum(MAINTENANCE_KINDS).meta({ id: 'MaintenanceKind' });
export type MaintenanceKind = z.infer<typeof MaintenanceKindSchema>;

const MAX_DETAILS_LENGTH = 5000;

/** Work done to an Item: what, when, what it cost and who did it. */
export const LogMaintenanceRequestSchema = z
  .object({
    title: RecordTitleSchema,
    kind: MaintenanceKindSchema,
    doneOn: z.iso.date(),
    details: z.string().trim().min(1).max(MAX_DETAILS_LENGTH).optional(),
    cost: MoneyAmountSchema.optional(),
    /** The Person who did it, from the workspace's People. */
    doneById: RecordIdSchema.optional(),
  })
  .meta({ id: 'LogMaintenanceRequest' });
export type LogMaintenanceRequest = z.infer<typeof LogMaintenanceRequestSchema>;

/** The maintenance logged, and the Money record that costs the Item when it had a cost. */
export const MaintenanceLoggedSchema = z
  .object({ maintenance: RecordSchema, cost: RecordSchema.nullable() })
  .meta({ id: 'MaintenanceLogged' });
export type MaintenanceLogged = z.infer<typeof MaintenanceLoggedSchema>;
