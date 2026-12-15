import type { TypeDefinition } from '../records/type-definition.js';

/**
 * Whether a spreadsheet column can fill the Type's cycle (how often it renews): only an
 * Obligation with a date that repeats has one, and an import makes it renew by itself.
 */
export function hasImportableCycle(type: TypeDefinition): boolean {
  return type.block === 'obligation' && type.recurringKeyDateField !== undefined;
}
