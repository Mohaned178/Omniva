import { amountTextOf, minorUnitsOfAmountText } from '@omniva/domain-rules';
import {
  isKnownCurrency,
  recordFieldsSchemaFor,
  reminderRulesFor,
  reminderRulesSchemaFor,
  RecordTitleSchema,
  type RecordFields,
  type RecordView,
  type ReminderRule,
  type TypeDefinition,
} from '@omniva/schemas';
import { z } from 'zod';
import { FIELD_KIND_INPUTS } from './field-kind-inputs';

/** What the form's inputs hold: text, keyed like the record. */
const RecordFormInputSchema = z.object({
  title: z.string(),
  // A Key date's input registers with no value until it is touched.
  fields: z.record(z.string(), z.string().optional()),
  /** Each Key date's reminder: days before it as text, or empty for none. */
  reminders: z.record(z.string(), z.string()),
});

export type RecordFormValues = z.input<typeof RecordFormInputSchema>;
export type RecordFormOutput = z.output<ReturnType<typeof recordFormSchemaFor>>;

/**
 * Validates the form with the same shared schemas the API uses (CODING_STANDARDS §10): the
 * inputs' text is first turned into the record's shape, with empty inputs left out, so errors
 * arrive at the same paths as the inputs. A Key date whose reminder choice was left alone keeps
 * the rules it had, even several set through the API.
 */
export function recordFormSchemaFor(type: TypeDefinition, record?: RecordView) {
  const initial = recordFormValuesOf(type, record).reminders;
  return RecordFormInputSchema.transform(({ title, fields, reminders }) => ({
    title,
    fields: toRecordFields(type, fields),
    reminderRules: type.keyDateFields.flatMap((field): ReminderRule[] => {
      const choice = reminders[field] ?? '';
      if (record && choice === initial[field]) return reminderRulesFor(record.reminderRules, field);
      return choice === '' ? [] : [{ keyDateField: field, daysBefore: Number(choice) }];
    }),
  })).pipe(
    z.object({
      title: RecordTitleSchema,
      fields: recordFieldsSchemaFor(type),
      reminderRules: reminderRulesSchemaFor(type),
    }),
  );
}

function toRecordFields(type: TypeDefinition, inputs: RecordFormValues['fields']): RecordFields {
  const fields: Record<string, string | number> = {};
  for (const { key, kind } of type.fields) {
    const text = inputs[key]?.trim() ?? '';
    if (text === '') continue;
    const money = type.moneyFields?.find(({ amountField }) => amountField === key);
    if (money !== undefined) {
      // An amount is written in the currency's major units and kept in its minor units.
      const currency = (inputs[money.currencyField] ?? '').trim().toUpperCase();
      fields[key] =
        (isKnownCurrency(currency) ? minorUnitsOfAmountText(text, currency) : undefined) ??
        FIELD_KIND_INPUTS[kind].fromInput(text);
    } else if (isCurrencyField(type, key)) fields[key] = text.toUpperCase();
    else fields[key] = FIELD_KIND_INPUTS[kind].fromInput(text);
  }
  return fields;
}

/** Whether the field holds the currency of one of the Type's amounts. */
export function isCurrencyField(type: TypeDefinition, key: string): boolean {
  return type.moneyFields?.some(({ currencyField }) => currencyField === key) === true;
}

/**
 * The form's starting values: empty for a new record with the reminders its Type sets by
 * default (spec D23), the record's own when editing.
 */
export function recordFormValuesOf(
  type: TypeDefinition,
  record: RecordView | undefined,
): RecordFormValues {
  const rules = record?.reminderRules ?? type.defaultReminderRules;
  const reminders = Object.fromEntries(
    type.keyDateFields.map((field) => {
      const [first] = reminderRulesFor(rules, field);
      return [field, first === undefined ? '' : String(first.daysBefore)];
    }),
  );
  if (!record) return { title: '', fields: {}, reminders };
  return {
    title: record.title,
    fields: Object.fromEntries(
      Object.entries(record.fields).map(([key, value]) => [
        key,
        inputTextOf(type, record, key, value),
      ]),
    ),
    reminders,
  };
}

/** What an input starts with: an amount in the currency's major units, anything else as it is. */
function inputTextOf(
  type: TypeDefinition,
  record: RecordView,
  key: string,
  value: string | number,
): string {
  const money = type.moneyFields?.find(({ amountField }) => amountField === key);
  const currency = money === undefined ? undefined : record.fields[money.currencyField];
  if (typeof value === 'number' && typeof currency === 'string' && isKnownCurrency(currency)) {
    return amountTextOf(value, currency);
  }
  return String(value);
}
