import type { KeyDateRole } from '@omniva/domain-rules';
import type { TypeDefinition } from '@omniva/schemas';

/** The part a Key date plays for its Type: the date that repeats, or the one it expires on. */
export function keyDateRoleOf(type: TypeDefinition, field: string): KeyDateRole | undefined {
  if (field === type.recurringKeyDateField) return 'recurring';
  if (field === type.expiryKeyDateField) return 'expiry';
  return undefined;
}

/**
 * The Key date a record of the Type renews or expires on, whose passing can make it expired:
 * a Document's expiry, or an Obligation's repeating renewal.
 */
export function renewalFieldOf(type: TypeDefinition): string | undefined {
  return type.expiryKeyDateField ?? type.recurringKeyDateField;
}
