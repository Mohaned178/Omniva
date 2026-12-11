import { BLOCKS } from '@omniva/domain-types';
import { foldedText } from '@omniva/domain-rules';
import { z } from 'zod';
import { LifeModuleSchema } from './life-module.js';
import {
  FIELD_KINDS,
  LabelSchema,
  MAX_REMINDER_DAYS_BEFORE,
  TypeNameSchema,
} from './type-definition.js';

/** How many fields one custom Type may define. */
const MAX_CUSTOM_TYPE_FIELDS = 30;

/** Measurement is not used in the MVP (spec, Domain model), so a custom Type cannot choose it. */
export const CUSTOM_TYPE_BLOCKS = BLOCKS.filter((block) => block !== 'measurement');

/** The kinds of field a Key date can be. */
const KEY_DATE_KINDS: readonly string[] = ['date', 'datetime'];

const CustomTypeFieldSchema = z
  .object({
    label: LabelSchema,
    kind: z.enum(FIELD_KINDS),
    /** Makes the field a Key date, which reminders, the calendar and the Overview read. */
    isKeyDate: z.boolean().optional(),
    /** How many days before a Key date its records are reminded by default; none when left out. */
    reminderDaysBefore: z.int().min(0).max(MAX_REMINDER_DAYS_BEFORE).optional(),
  })
  .meta({ id: 'CustomTypeField' });

/**
 * A new custom Type (spec C31): its name, the building block it is built on, where it lives
 * (a module, or the general area) and its fields, some of which may be Key dates. Omniva gives
 * the Type and its fields their keys.
 */
export const CustomTypeRequestSchema = z
  .object({
    name: TypeNameSchema,
    block: z.enum(CUSTOM_TYPE_BLOCKS),
    homeModule: LifeModuleSchema,
    fields: CustomTypeFieldSchema.array().max(MAX_CUSTOM_TYPE_FIELDS),
  })
  .superRefine(({ fields }, context) => {
    for (const [index, field] of fields.entries()) {
      if (field.isKeyDate && !KEY_DATE_KINDS.includes(field.kind)) {
        context.addIssue({
          code: 'custom',
          path: ['fields', index, 'isKeyDate'],
          message: 'Only a date can be a Key date',
        });
      }
      if (field.reminderDaysBefore !== undefined && !field.isKeyDate) {
        context.addIssue({
          code: 'custom',
          path: ['fields', index, 'reminderDaysBefore'],
          message: 'Only a Key date can have a default reminder',
        });
      }
      const first = fields.findIndex(
        (other) => foldedText(other.label) === foldedText(field.label),
      );
      if (first !== index) {
        context.addIssue({
          code: 'custom',
          path: ['fields', index, 'label'],
          message: 'Two fields of a Type cannot share a label',
        });
      }
    }
  })
  .meta({ id: 'CustomTypeRequest' });
export type CustomTypeRequest = z.infer<typeof CustomTypeRequestSchema>;
