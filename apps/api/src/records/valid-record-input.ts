import {
  recordFieldsSchemaFor,
  reminderRulesSchemaFor,
  type RecordFields,
  type ReminderRule,
  type TypeDefinition,
} from '@omniva/schemas';
import { parseInput } from '../platform/validation/parse-input.js';

/** The fields, validated against the record's Type definition (ADR 0011). */
export function validFields(type: TypeDefinition, fields: RecordFields): RecordFields {
  return parseInput(recordFieldsSchemaFor(type), fields);
}

/**
 * The record's own reminder rules, validated against its Type, with a rule given twice kept
 * once, in the order given.
 */
export function validReminderRules(
  type: TypeDefinition,
  rules: readonly ReminderRule[],
): readonly ReminderRule[] {
  const valid = parseInput(reminderRulesSchemaFor(type), rules);
  return valid.filter(
    (rule, index) =>
      valid.findIndex(
        ({ keyDateField, daysBefore }) =>
          keyDateField === rule.keyDateField && daysBefore === rule.daysBefore,
      ) === index,
  );
}
