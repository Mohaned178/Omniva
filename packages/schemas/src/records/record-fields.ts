import { parseDateValue, parseTimedValue } from '@omniva/domain-rules';
import { z } from 'zod';
import { CurrencyCodeSchema } from '../money/currency-code.js';
import { isCurrencyField } from './is-currency-field.js';
import { moneyFieldOf } from './money-field-of.js';
import type { FieldKind, TypeDefinition } from './type-definition.js';

const MAX_TEXT_FIELD_LENGTH = 500;

/**
 * A record's Type-specific fields by key, stored in one flexible structured field (ADR 0011).
 * This is the shape on the wire; `recordFieldsSchemaFor` validates against the Type itself.
 */
export const RecordFieldsSchema = z
  .record(z.string(), z.union([z.string(), z.number()]))
  .meta({ id: 'RecordFields' });
export type RecordFields = z.infer<typeof RecordFieldsSchema>;

/**
 * A local time with its offset and time zone, `2027-03-26T18:00+01:00[Europe/Berlin]`: a Timed
 * Event's start, which keeps its own zone (GLOSSARY.md, Timed Event).
 */
const TIMED_SCHEMA = z.string().refine((text) => parseTimedValue(text) !== undefined);

const VALUE_SCHEMAS: Readonly<Record<FieldKind, z.ZodType<string | number>>> = {
  text: z.string().trim().min(1).max(MAX_TEXT_FIELD_LENGTH),
  // Zod 4 numbers refuse NaN and infinities already.
  number: z.number(),
  date: z.iso.date(),
  datetime: z.union([TIMED_SCHEMA, z.iso.date()]),
};

/**
 * A Key date field also takes a month only (`2027-03`) or the mark `missing` (spec D42), so a
 * record holds what the user actually knows; a date-and-time one also takes a timed start.
 */
const KEY_DATE_SCHEMAS: Readonly<Record<'date' | 'datetime', z.ZodType<string>>> = {
  date: z.string().refine((text) => parseDateValue(text) !== undefined),
  datetime: z
    .string()
    .refine((text) => parseDateValue(text) !== undefined || parseTimedValue(text) !== undefined),
};

/** Money is counted in whole minor units, so the sum of any two amounts stays exact. */
const MONEY_AMOUNT_SCHEMA = z.int();

function schemaOf(definition: TypeDefinition, key: string, kind: FieldKind) {
  if (moneyFieldOf(definition, key) !== undefined) return MONEY_AMOUNT_SCHEMA;
  if (isCurrencyField(definition, key)) return CurrencyCodeSchema;
  if (definition.keyDateFields.includes(key) && (kind === 'date' || kind === 'datetime')) {
    return KEY_DATE_SCHEMAS[kind];
  }
  return VALUE_SCHEMAS[kind];
}

/**
 * Validates a record's fields against its Type definition (ADR 0011): only the Type's own
 * fields, each holding its kind of value. Every field is optional, so a record can start with
 * just its title and grow.
 */
export function recordFieldsSchemaFor(
  definition: TypeDefinition,
): z.ZodType<RecordFields, RecordFields> {
  // The shape is only known at run time, so the inferred type is widened to the fields' own.
  return z
    .strictObject(
      Object.fromEntries(
        definition.fields.map(({ key, kind }) => [key, schemaOf(definition, key, kind).optional()]),
      ),
    )
    .superRefine((fields, context) => {
      for (const { amountField, currencyField } of definition.moneyFields ?? []) {
        if (fields[amountField] !== undefined && fields[currencyField] === undefined) {
          context.addIssue({
            code: 'custom',
            path: [currencyField],
            message: 'An amount of money needs its currency',
          });
        }
      }
    }) as unknown as z.ZodType<RecordFields, RecordFields>;
}
