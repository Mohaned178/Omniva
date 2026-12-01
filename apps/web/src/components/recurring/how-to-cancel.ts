import type { TypeDefinition } from '@omniva/schemas';

/** The text field where the user writes down how to cancel a commitment (spec H3 105). */
export const HOW_TO_CANCEL_FIELD = 'howToCancel';

/** Whether a Type's records say how to cancel, which is what makes them cancellable here. */
export function isCancellable(type: TypeDefinition): boolean {
  return type.fields.some(({ key }) => key === HOW_TO_CANCEL_FIELD);
}
