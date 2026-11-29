import { z } from 'zod';
import { LabelSchema } from './type-definition.js';

/** How many custom fields one record may carry. */
const MAX_CUSTOM_FIELDS = 25;
const MAX_CUSTOM_VALUE_LENGTH = 500;

/**
 * A detail the user added to one record beyond its Type's fields, such as "Parking space":
 * "B-14" (spec C33). It is a label and a text or number value; it is never a Key date.
 */
export const CustomFieldSchema = z
  .object({
    label: LabelSchema,
    value: z.union([z.string().trim().min(1).max(MAX_CUSTOM_VALUE_LENGTH), z.number()]),
  })
  .meta({ id: 'CustomField' });
export type CustomField = z.infer<typeof CustomFieldSchema>;

/** The key two labels are compared by: "Spare keys" and " spare  KEYS" are one label. */
export function labelKeyOf(label: string): string {
  return label.trim().replace(/\s+/gu, ' ').toLowerCase();
}

/** A record's custom fields, each label once; given on a change, they replace the old ones. */
export const CustomFieldsSchema = CustomFieldSchema.array()
  .max(MAX_CUSTOM_FIELDS)
  .superRefine((fields, context) => {
    for (const [index, { label }] of fields.entries()) {
      const first = fields.findIndex((other) => labelKeyOf(other.label) === labelKeyOf(label));
      if (first !== index) {
        context.addIssue({
          code: 'custom',
          path: [index, 'label'],
          message: 'Two custom fields cannot share a label',
        });
      }
    }
  })
  .meta({ id: 'CustomFields' });
export type CustomFields = z.infer<typeof CustomFieldsSchema>;
