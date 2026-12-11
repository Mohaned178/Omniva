import {
  CUSTOM_TYPE_BLOCKS,
  CustomTypeRequestSchema,
  FIELD_KINDS,
  LifeModuleSchema,
  type CustomTypeRequest,
  type FieldKind,
} from '@omniva/schemas';
import { z } from 'zod';

/** The kinds of field that can be an important date. */
const DATE_KINDS: readonly FieldKind[] = ['date', 'datetime'];

/** What a new detail starts as: nothing named yet, plain text, not a date. */
export const NEW_DETAIL = { label: '', kind: 'text', isKeyDate: false, reminder: '' } as const;

/** A date that is important starts with a reminder a week ahead, which the user can change. */
export const DEFAULT_REMINDER = '7';

/** What the form's inputs hold: text and switches, one row for each detail. */
const CustomTypeFormInputSchema = z.object({
  name: z.string(),
  homeModule: LifeModuleSchema,
  block: z.enum(CUSTOM_TYPE_BLOCKS),
  fields: z.array(
    z.object({
      label: z.string(),
      kind: z.enum(FIELD_KINDS),
      isKeyDate: z.boolean(),
      /** Days before the important date as text, or empty for no reminder. */
      reminder: z.string(),
    }),
  ),
});

export type CustomTypeFormValues = z.input<typeof CustomTypeFormInputSchema>;
export type CustomTypeFormOutput = CustomTypeRequest;

/**
 * Validates the form with the same shared schema the API uses (CODING_STANDARDS §10): the inputs
 * are first turned into the request, so errors arrive at the same paths as the inputs. A detail
 * that is not a date cannot be an important date, and only an important date has a reminder.
 */
export const customTypeFormSchema = CustomTypeFormInputSchema.transform(
  ({ name, homeModule, block, fields }) => ({
    name,
    homeModule,
    block,
    fields: fields.map(({ label, kind, isKeyDate, reminder }) => {
      const field: CustomTypeRequest['fields'][number] = { label, kind };
      if (isKeyDate && DATE_KINDS.includes(kind)) {
        field.isKeyDate = true;
        if (reminder !== '') field.reminderDaysBefore = Number(reminder);
      }
      return field;
    }),
  }),
).pipe(CustomTypeRequestSchema);
