import { RECURRING_BLOCKS } from '@omniva/domain-rules';
import { z } from 'zod';
import { BlockSchema } from './block.js';
import { LifeModuleSchema } from './life-module.js';
import { TypeKeySchema } from './type-key.js';

const MAX_FIELD_KEY_LENGTH = 64;

/**
 * What a field holds: free text, a number, a calendar date, or a date that may carry a time of
 * day in its own time zone, as a Timed Event's start does (GLOSSARY.md, Timed Event).
 */
export const FIELD_KINDS = ['text', 'number', 'date', 'datetime'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** The kinds a Key date can be. */
export const KEY_DATE_KINDS: readonly FieldKind[] = ['date', 'datetime'];

/** Names a field within its Type, such as `registrationNumber`. */
export const FieldKeySchema = z
  .string()
  .max(MAX_FIELD_KEY_LENGTH)
  .regex(/^[a-z][A-Za-z0-9]*$/)
  .meta({ id: 'FieldKey' });

const MAX_LABEL_LENGTH = 60;

/** What the user calls a field or a custom field, such as "Frame size". */
export const LabelSchema = z.string().trim().min(1).max(MAX_LABEL_LENGTH);

/**
 * One Type-specific field a record of the Type may carry. A custom Type's fields also carry
 * the label their maker gave them; a built-in Type's are labelled by the translation files.
 */
export const FieldDefinitionSchema = z
  .object({
    key: FieldKeySchema,
    kind: z.enum(FIELD_KINDS),
    label: LabelSchema.optional(),
    /**
     * A Sensitive field (GLOSSARY.md): kept encrypted with the Workspace key, so it cannot be
     * searched, and changed on the timeline without its values (ADR 0013).
     */
    isSensitive: z.boolean().optional(),
  })
  .meta({ id: 'FieldDefinition' });
export type FieldDefinition = z.infer<typeof FieldDefinitionSchema>;

/** As early as a reminder can come: two years covers any renewal or expiry. */
export const MAX_REMINDER_DAYS_BEFORE = 730;

/**
 * When a reminder comes (GLOSSARY.md, Reminder rule): some days before one of a Type's Key
 * dates. A Type sets the rules its new records start with; each record then has its own.
 */
export const ReminderRuleSchema = z
  .object({
    keyDateField: FieldKeySchema,
    daysBefore: z.int().min(0).max(MAX_REMINDER_DAYS_BEFORE),
  })
  .meta({ id: 'ReminderRule' });
export type ReminderRule = z.infer<typeof ReminderRuleSchema>;

/**
 * Two of a Type's date fields where `earlier` should not come after `later`, such as an
 * issue date and an expiry; a pair that breaks it is flagged before saving (spec D45).
 */
export const DateOrderSchema = z
  .object({ earlier: FieldKeySchema, later: FieldKeySchema })
  .meta({ id: 'DateOrder' });
export type DateOrder = z.infer<typeof DateOrderSchema>;

const MAX_TYPE_NAME_LENGTH = 60;

/** What the user calls a custom Type, such as "Bicycle". */
export const TypeNameSchema = z.string().trim().min(1).max(MAX_TYPE_NAME_LENGTH);

/**
 * A number field that holds an amount of money in whole minor units, and the text field beside
 * it that holds its ISO 4217 currency (GLOSSARY.md, Money record).
 */
export const MoneyFieldSchema = z
  .object({ amountField: FieldKeySchema, currencyField: FieldKeySchema })
  .meta({ id: 'MoneyField' });
export type MoneyField = z.infer<typeof MoneyFieldSchema>;

/**
 * What one cycle of an Obligation costs: one of its money fields, and the date field that
 * holds the last day it runs when it has one, such as a loan's final payment. Each cycle
 * projects a Money record (ADR 0003).
 */
export const CycleCostSchema = z
  .object({ amountField: FieldKeySchema, endsOnField: FieldKeySchema.optional() })
  .meta({ id: 'CycleCost' });
export type CycleCost = z.infer<typeof CycleCostSchema>;

const TypeDefinitionShape = z.object({
  key: TypeKeySchema,
  /** Set on a custom Type, named by the user; a built-in Type is named by the translation files. */
  name: TypeNameSchema.optional(),
  block: BlockSchema,
  homeModule: LifeModuleSchema,
  alsoShownIn: z.array(LifeModuleSchema).optional(),
  /** The Type's records have a Holder: the one Person they involve (GLOSSARY.md, Holder). */
  hasHolder: z.boolean().optional(),
  /**
   * Only Omniva makes the Type's records, for something the user did, such as disposing of an
   * Item; a module's list does not offer to add one.
   */
  isMadeByOmniva: z.boolean().optional(),
  fields: z.array(FieldDefinitionSchema),
  keyDateFields: z.array(FieldKeySchema),
  defaultReminderRules: z.array(ReminderRuleSchema),
  dateOrder: z.array(DateOrderSchema),
  recurringKeyDateField: FieldKeySchema.optional(),
  expiryKeyDateField: FieldKeySchema.optional(),
  /** The fields that hold money; any other number is just a number. */
  moneyFields: z.array(MoneyFieldSchema).optional(),
  /**
   * The amount field of the money field that holds what the Item cost to buy. Its cost of
   * ownership counts that price as a recorded part (GLOSSARY.md, Cost of ownership).
   */
  purchasePriceField: FieldKeySchema.optional(),
  /** Set on an Obligation Type whose cycles each cost something. */
  cycleCost: CycleCostSchema.optional(),
});
type Definition = z.infer<typeof TypeDefinitionShape>;

/** Where a definition breaks the shared shape, and how. */
interface DefinitionIssue {
  readonly path: readonly (string | number)[];
  readonly message: string;
}

/** One rule every definition keeps; each finds the places a definition breaks it. */
type DefinitionCheck = (definition: Definition) => readonly DefinitionIssue[];

function dateFieldsOf({ fields }: Definition): ReadonlySet<string> {
  return new Set(fields.filter(({ kind }) => KEY_DATE_KINDS.includes(kind)).map(({ key }) => key));
}

function kindOf(fields: Definition['fields'], key: string): FieldKind | undefined {
  return fields.find((field) => field.key === key)?.kind;
}

const DEFINITION_CHECKS: readonly DefinitionCheck[] = [
  ({ fields }) =>
    fields.flatMap(({ key }, index) =>
      fields.findIndex((other) => other.key === key) === index
        ? []
        : [{ path: ['fields', index, 'key'], message: 'Two fields of a Type cannot share a key' }],
    ),
  ({ alsoShownIn, homeModule }) =>
    (alsoShownIn ?? []).includes(homeModule)
      ? [{ path: ['alsoShownIn'], message: 'A record is not also shown where it is at home' }]
      : [],
  (definition) =>
    definition.dateOrder.flatMap((order, index) =>
      (['earlier', 'later'] as const)
        .filter((side) => !dateFieldsOf(definition).has(order[side]))
        .map((side) => ({
          path: ['dateOrder', index, side],
          message: 'A date order must name the Type’s date fields',
        })),
    ),
  (definition) =>
    definition.keyDateFields.flatMap((field, index) =>
      dateFieldsOf(definition).has(field)
        ? []
        : [
            {
              path: ['keyDateFields', index],
              message: 'A Key date must be one of the Type’s date fields',
            },
          ],
    ),
  ({ recurringKeyDateField, keyDateFields, block }) => {
    if (recurringKeyDateField === undefined) return [];
    const path = ['recurringKeyDateField'];
    return [
      ...(keyDateFields.includes(recurringKeyDateField)
        ? []
        : [{ path, message: 'The date that repeats must be one of the Type’s Key dates' }]),
      ...(RECURRING_BLOCKS.includes(block)
        ? []
        : [{ path, message: 'Only Obligations, Tasks and Events repeat' }]),
    ];
  },
  ({ expiryKeyDateField, keyDateFields, block }) => {
    if (expiryKeyDateField === undefined) return [];
    const path = ['expiryKeyDateField'];
    return [
      ...(keyDateFields.includes(expiryKeyDateField)
        ? []
        : [{ path, message: 'The expiry must be one of the Type’s Key dates' }]),
      ...(block === 'document'
        ? []
        : [{ path, message: 'Only a Document expires on a date of its own' }]),
    ];
  },
  ({ fields, moneyFields }) =>
    (moneyFields ?? []).flatMap(({ amountField, currencyField }, index) => [
      ...(kindOf(fields, amountField) === 'number'
        ? []
        : [
            {
              path: ['moneyFields', index, 'amountField'],
              message: 'A money amount must be one of the Type’s number fields',
            },
          ]),
      ...(kindOf(fields, currencyField) === 'text'
        ? []
        : [
            {
              path: ['moneyFields', index, 'currencyField'],
              message: 'A currency must be one of the Type’s text fields',
            },
          ]),
    ]),
  ({ purchasePriceField, moneyFields, block }) => {
    if (purchasePriceField === undefined) return [];
    const path = ['purchasePriceField'];
    return [
      ...((moneyFields ?? []).some(({ amountField }) => amountField === purchasePriceField)
        ? []
        : [{ path, message: 'A purchase price must be one of the Type’s money fields' }]),
      ...(block === 'item' ? [] : [{ path, message: 'Only an Item has a purchase price' }]),
    ];
  },
  ({ cycleCost, moneyFields, block, recurringKeyDateField, fields }) => {
    if (cycleCost === undefined) return [];
    const path = ['cycleCost'];
    return [
      ...((moneyFields ?? []).some(({ amountField }) => amountField === cycleCost.amountField)
        ? []
        : [
            {
              path: [...path, 'amountField'],
              message: 'A cycle’s cost must be one of the Type’s money fields',
            },
          ]),
      ...(block === 'obligation' && recurringKeyDateField !== undefined
        ? []
        : [{ path, message: 'Only an Obligation with a date that repeats has cycles to cost' }]),
      ...(cycleCost.endsOnField === undefined || kindOf(fields, cycleCost.endsOnField) === 'date'
        ? []
        : [
            {
              path: [...path, 'endsOnField'],
              message: 'The day a cycle’s cost ends must be one of the Type’s date fields',
            },
          ]),
    ];
  },
  ({ defaultReminderRules, keyDateFields }) =>
    defaultReminderRules.flatMap((rule, index) =>
      keyDateFields.includes(rule.keyDateField)
        ? []
        : [
            {
              path: ['defaultReminderRules', index, 'keyDateField'],
              message: 'A reminder rule must name one of the Type’s Key dates',
            },
          ],
    ),
];

/**
 * The one definition shape every Type uses, built in or custom (ADR 0007, ADR 0011): its
 * fields, which of them are Key dates, the reminders it sets by default, its home module (and
 * the other modules that show its records, never holding a copy) and the building block it is
 * built on. An Obligation, Task or Event Type may name the Key date
 * that repeats (its renewal, due date or start); a Document Type the Key date it expires on.
 */
export const TypeDefinitionSchema = TypeDefinitionShape.superRefine((definition, context) => {
  for (const check of DEFINITION_CHECKS) {
    for (const { path, message } of check(definition)) {
      context.addIssue({ code: 'custom', path: [...path], message });
    }
  }
}).meta({ id: 'TypeDefinition' });
export type TypeDefinition = z.infer<typeof TypeDefinitionSchema>;

/** The Types a workspace can create records of. */
export const TypeListSchema = z
  .object({ types: z.array(TypeDefinitionSchema) })
  .meta({ id: 'TypeList' });
export type TypeList = z.infer<typeof TypeListSchema>;
