import {
  amountTextOf,
  longestReminderLead,
  minorUnitsOfAmountText,
  parseDateValue,
  parseRecurrenceRule,
} from '@omniva/domain-rules';
import {
  isCurrencyField,
  isKnownCurrency,
  moneyFieldOf,
  recordFieldsSchemaFor,
  RecordRecurrenceSchema,
  reminderRulesFor,
  reminderRulesSchemaFor,
  RecordTitleSchema,
  type FieldKind,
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
  /** How a renewing commitment repeats, as a rule such as FREQ=MONTHLY;INTERVAL=1, or empty. */
  cycle: z.string(),
  isAutoRenewing: z.boolean(),
});

type RecordFormInput = z.output<typeof RecordFormInputSchema>;

/** An Obligation's cycle always says whether it renews on its own. */
const CycleSchema = RecordRecurrenceSchema.required({ isAutoRenewing: true });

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
  return RecordFormInputSchema.superRefine((values, context) => {
    for (const { path, message } of cycleIssuesIn(type, values)) {
      context.addIssue({ code: 'custom', path, message });
    }
  })
    .transform(({ title, fields, reminders, cycle, isAutoRenewing }) => ({
      title,
      fields: toRecordFields(type, fields),
      ...recurrenceOf(type, cycle, isAutoRenewing),
      reminderRules: type.keyDateFields.flatMap((field): ReminderRule[] => {
        const choice = reminders[field] ?? '';
        if (record && choice === initial[field])
          return reminderRulesFor(record.reminderRules, field);
        return choice === '' ? [] : [{ keyDateField: field, daysBefore: Number(choice) }];
      }),
    }))
    .pipe(
      z.object({
        title: RecordTitleSchema,
        fields: recordFieldsSchemaFor(type),
        reminderRules: reminderRulesSchemaFor(type),
        recurrence: CycleSchema.nullable().optional(),
      }),
    );
}

/**
 * What a renewing commitment's cycle needs to be counted: the exact day it renews on, and no
 * reminder that would come before the renewal before it (the API refuses both).
 */
function cycleIssuesIn(
  type: TypeDefinition,
  { fields, reminders, cycle }: RecordFormInput,
): readonly { readonly path: (string | number)[]; readonly message: string }[] {
  const field = type.recurringKeyDateField;
  const rule = parseRecurrenceRule(cycle);
  if (type.cycleCost === undefined || field === undefined || rule === undefined) return [];
  if (parseDateValue(fields[field] ?? '')?.precision !== 'exact') {
    return [{ path: ['cycle'], message: 'needsDate' }];
  }
  const lead = reminders[field] ?? '';
  return lead !== '' && Number(lead) > longestReminderLead(rule)
    ? [{ path: ['reminders', field], message: 'reminderTooEarly' }]
    : [];
}

/**
 * The recurrence the form asks for, named only for a Type with a price per cycle (the form
 * manages no other Type's): null clears it when the user chose no cycle.
 */
function recurrenceOf(
  type: TypeDefinition,
  cycle: string,
  isAutoRenewing: boolean,
): { readonly recurrence?: z.output<typeof CycleSchema> | null | undefined } {
  if (type.cycleCost === undefined) return {};
  return { recurrence: cycle === '' ? null : { rule: cycle, isAutoRenewing } };
}

function toRecordFields(type: TypeDefinition, inputs: RecordFormValues['fields']): RecordFields {
  const fields: Record<string, string | number> = {};
  for (const { key, kind } of type.fields) {
    const text = inputs[key]?.trim() ?? '';
    if (text === '') continue;
    fields[key] = valueOfInput(type, inputs, key, kind, text);
  }
  return fields;
}

/** What an input's text means for its field: amounts and currencies read as money, the rest by kind. */
function valueOfInput(
  type: TypeDefinition,
  inputs: RecordFormValues['fields'],
  key: string,
  kind: FieldKind,
  text: string,
): string | number {
  const money = moneyFieldOf(type, key);
  if (money !== undefined) {
    // An amount is written in the currency's major units and kept in its minor units.
    const currency = (inputs[money.currencyField] ?? '').trim().toUpperCase();
    return (
      (isKnownCurrency(currency) ? minorUnitsOfAmountText(text, currency) : undefined) ??
      FIELD_KIND_INPUTS[kind].fromInput(text)
    );
  }
  if (isCurrencyField(type, key)) return text.toUpperCase();
  return FIELD_KIND_INPUTS[kind].fromInput(text);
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
  if (!record) return { title: '', fields: {}, reminders, cycle: '', isAutoRenewing: true };
  return {
    title: record.title,
    fields: Object.fromEntries(
      Object.entries(record.fields).map(([key, value]) => [
        key,
        inputTextOf(type, record, key, value),
      ]),
    ),
    reminders,
    cycle: record.recurrence?.rule ?? '',
    isAutoRenewing: record.recurrence?.isAutoRenewing ?? true,
  };
}

/** What an input starts with: an amount in the currency's major units, anything else as it is. */
function inputTextOf(
  type: TypeDefinition,
  record: RecordView,
  key: string,
  value: string | number,
): string {
  const money = moneyFieldOf(type, key);
  const currency = money === undefined ? undefined : record.fields[money.currencyField];
  if (typeof value === 'number' && typeof currency === 'string' && isKnownCurrency(currency)) {
    return amountTextOf(value, currency);
  }
  return String(value);
}
