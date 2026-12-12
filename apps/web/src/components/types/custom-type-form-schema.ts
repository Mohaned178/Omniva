import {
  CUSTOM_TYPE_BLOCKS,
  CustomTypeRequestSchema,
  FIELD_KINDS,
  KEY_DATE_KINDS,
  type CustomTypeRequest,
} from '@omniva/schemas';
import { z } from 'zod';
import { GENERAL_MODULE } from '@/lib/modules';

/** What a new detail starts as: nothing named yet, plain text, not a date. */
export const NEW_DETAIL = { label: '', kind: 'text', isKeyDate: false, reminder: '' } as const;

/** A date that is important starts with a reminder a week ahead, which the user can change. */
export const DEFAULT_REMINDER = '7';

/** What the form's inputs hold: text and switches, one row for each detail. */
const CustomTypeFormInputSchema = z.object({
  name: z.string(),
  /** Empty until the user chooses an area; the request's schema then refuses it. */
  homeModule: z.string(),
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
      if (isKeyDate && KEY_DATE_KINDS.includes(kind)) {
        field.isKeyDate = true;
        if (reminder !== '') field.reminderDaysBefore = Number(reminder);
      }
      return field;
    }),
  }),
).transform((request, context) => {
  // A missing area must not hide the other problems: the request's own refinements are skipped
  // when its area is invalid, so they run with the general area and the area is reported apart.
  const isAreaMissing = request.homeModule === '';
  const parsed = CustomTypeRequestSchema.safeParse(
    isAreaMissing ? { ...request, homeModule: GENERAL_MODULE } : request,
  );
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      // Each problem keeps its own code: the form words "too long", "missing" and "twice" by it.
      context.addIssue({ ...issue });
    }
  }
  if (isAreaMissing) {
    context.addIssue({ code: 'custom', path: ['homeModule'], message: 'Choose an area' });
  }
  return parsed.success && !isAreaMissing ? parsed.data : z.NEVER;
});
