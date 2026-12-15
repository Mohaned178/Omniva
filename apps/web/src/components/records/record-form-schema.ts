import {
  amountTextOf,
  foldedText,
  longestReminderLead,
  normalizedTags,
  minorUnitsOfAmountText,
  parseDateValue,
  parseRecurrenceRule,
} from '@omniva/domain-rules';
import {
  CustomFieldsSchema,
  isCurrencyField,
  isKnownCurrency,
  moneyFieldOf,
  recordFieldsSchemaFor,
  RecordRecurrenceSchema,
  RecordTagsSchema,
  reminderRulesFor,
  reminderRulesSchemaFor,
  RecordTitleSchema,
  type CustomFields,
  type FieldKind,
  type RecordFields,
  type RecordView,
  type ReminderRule,
  type TypeDefinition,
} from '@omniva/schemas';
import { z } from 'zod';
import { FIELD_KIND_INPUTS } from './field-kind-inputs';
import { repeatsInForm } from './form-groups';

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
  /** The tags added so far, as typed (Omniva keeps them in lower case, once each). */
  tags: z.array(z.string()),
  /** The custom fields, one per row of the form; a row with nothing in it is left out. */
  customFields: z.array(z.object({ label: z.string(), value: z.string() })),
});

type RecordFormInput = z.output<typeof RecordFormInputSchema>;

/**
 * An Obligation's cycle always says whether it renews on its own; a Task's or Event's names the
 * rule alone.
 */
const CycleSchema = z.union([
  RecordRecurrenceSchema.required({ isAutoRenewing: true }),
  RecordRecurrenceSchema.omit({ isAutoRenewing: true }),
]);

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
    for (const { path, message } of [...cycleIssuesIn(type, values), ...extrasIssuesIn(values)]) {
      context.addIssue({ code: 'custom', path, message });
    }
  })
    .transform(({ title, fields, reminders, cycle, isAutoRenewing, tags, customFields }) => ({
      title,
      fields: toRecordFields(type, fields),
      tags: [...normalizedTags(tags)],
      customFields: customFieldsOf(customFields, record?.customFields),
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
        tags: RecordTagsSchema,
        customFields: CustomFieldsSchema,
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
  const isCycle = type.cycleCost !== undefined || repeatsInForm(type);
  if (!isCycle || field === undefined || rule === undefined) return [];
  if (parseDateValue(fields[field] ?? '')?.precision !== 'exact') {
    return [{ path: ['cycle'], message: 'needsDate' }];
  }
  const lead = reminders[field] ?? '';
  return lead !== '' && Number(lead) > longestReminderLead(rule)
    ? [{ path: ['reminders', field], message: 'reminderTooEarly' }]
    : [];
}

/** The rows of custom fields that say something, each with the number of its row in the form. */
function filledRows(
  rows: RecordFormInput['customFields'],
): readonly { readonly index: number; readonly label: string; readonly value: string }[] {
  return rows
    .map(({ label, value }, index) => ({ index, label: label.trim(), value: value.trim() }))
    .filter(({ label, value }) => label !== '' || value !== '');
}

/**
 * What is wrong with the tags and custom fields, at the paths of the form's inputs: a field
 * needs a label and a value, labels differ, and the shared limits hold (spec C33).
 */
function extrasIssuesIn({
  tags,
  customFields,
}: RecordFormInput): readonly { readonly path: (string | number)[]; readonly message: string }[] {
  const issues: { path: (string | number)[]; message: string }[] = [];
  if (!RecordTagsSchema.safeParse(normalizedTags(tags)).success) {
    issues.push({ path: ['tags'], message: 'tags' });
  }
  const rows = filledRows(customFields);
  for (const { index, label, value } of rows) {
    if (label === '')
      issues.push({ path: ['customFields', index, 'label'], message: 'needsLabel' });
    if (value === '')
      issues.push({ path: ['customFields', index, 'value'], message: 'needsValue' });
  }
  const complete = rows.filter(({ label, value }) => label !== '' && value !== '');
  const shared = CustomFieldsSchema.safeParse(
    complete.map(({ label, value }) => ({ label, value })),
  );
  if (shared.success) return issues;
  for (const { path, code } of shared.error.issues) {
    const [position, property] = path;
    const row = typeof position === 'number' ? complete[position] : undefined;
    issues.push({
      path: row === undefined ? ['customFields'] : ['customFields', row.index, String(property)],
      message:
        row === undefined ? 'tooManyFields' : code === 'custom' ? 'duplicateLabel' : 'tooLong',
    });
  }
  return issues;
}

/** The custom fields the form holds, trimmed, without its empty rows; a number stays a number. */
function customFieldsOf(
  rows: RecordFormInput['customFields'],
  before: CustomFields | undefined,
): CustomFields {
  return filledRows(rows).map(({ label, value }) => {
    const was = before?.find((field) => foldedText(field.label) === foldedText(label))?.value;
    return { label, value: typeof was === 'number' && String(was) === value ? was : value };
  });
}

/**
 * The recurrence the form asks for, named only for a Type with a price per cycle or one that
 * repeats (the form manages no other Type's): null clears it when the user chose no cycle. Only
 * an Obligation's says whether it renews on its own.
 */
function recurrenceOf(
  type: TypeDefinition,
  cycle: string,
  isAutoRenewing: boolean,
): { readonly recurrence?: z.output<typeof CycleSchema> | null | undefined } {
  if (repeatsInForm(type)) return { recurrence: cycle === '' ? null : { rule: cycle } };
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
  if (!record) {
    return {
      title: '',
      fields: {},
      reminders,
      cycle: '',
      isAutoRenewing: true,
      tags: [],
      customFields: [],
    };
  }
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
    tags: [...record.tags],
    customFields: record.customFields.map(({ label, value }) => ({ label, value: String(value) })),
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
