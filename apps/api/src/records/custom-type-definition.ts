import { randomUUID } from 'node:crypto';
import {
  TypeDefinitionSchema,
  type CustomTypeRequest,
  type FieldDefinition,
  type TypeDefinition,
} from '@omniva/schemas';

/** Names the Types users make, so a key can never be one a built-in Type has. */
const CUSTOM_TYPE_KEY_PREFIX = 'custom_';

/** A new key for a custom Type: random, so it is never guessed and never clashes (§6). */
export function newCustomTypeKey(): string {
  return `${CUSTOM_TYPE_KEY_PREFIX}${randomUUID().replaceAll('-', '')}`;
}

/**
 * The definition of the custom Type the user asked for, in the one shape every Type uses
 * (ADR 0011). The user names fields by label; Omniva keys them by position, so a label in any
 * script stays free of the key rules. A Key date field the user gave a reminder gets it as a
 * default rule; each record may still choose its own.
 */
export function customTypeDefinitionOf(request: CustomTypeRequest, key: string): TypeDefinition {
  const fields: readonly FieldDefinition[] = request.fields.map(({ label, kind }, index) => ({
    key: `field${String(index + 1)}`,
    kind,
    label,
  }));
  return customTypeOf({
    key,
    name: request.name,
    block: request.block,
    homeModule: request.homeModule,
    fields,
    keyDateFields: fields.filter((_, index) => request.fields[index]?.isKeyDate).map((f) => f.key),
    defaultReminderRules: fields.flatMap(({ key }, index) => {
      const daysBefore = request.fields[index]?.reminderDaysBefore;
      return daysBefore === undefined ? [] : [{ keyDateField: key, daysBefore }];
    }),
    dateOrder: [],
  });
}

/**
 * A custom Type as stored, read into the one definition shape. An Event repeats its first Key
 * date, which a Type stored before Events could repeat gets here, so no stored data changes.
 */
export function customTypeOf(stored: unknown): TypeDefinition {
  const definition = TypeDefinitionSchema.parse(stored);
  const [firstKeyDate] = definition.keyDateFields;
  if (
    definition.block !== 'event' ||
    definition.recurringKeyDateField !== undefined ||
    firstKeyDate === undefined
  ) {
    return definition;
  }
  return { ...definition, recurringKeyDateField: firstKeyDate };
}
