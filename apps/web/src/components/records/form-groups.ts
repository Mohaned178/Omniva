import { moneyFieldOf, type FieldDefinition, type TypeDefinition } from '@omniva/schemas';

/** One row of a form card: a field, an amount with its currency beside it, or the cycle. */
export type FormRow =
  | { readonly kind: 'field'; readonly field: FieldDefinition }
  | {
      readonly kind: 'money';
      readonly amount: FieldDefinition;
      readonly currency: FieldDefinition;
    }
  | { readonly kind: 'cycle' };

/** What each card of the form holds for a Type: the basics, and the dates with their reminders. */
export interface FormGroups {
  readonly basics: readonly FormRow[];
  readonly dates: readonly FieldDefinition[];
}

/**
 * Whether the form offers "Repeats" for the Type: a Task or an Event whose date can come round
 * again. An Obligation's cycle is its own row, tied to its price, and says whether it auto-renews.
 */
export function repeatsInForm(type: TypeDefinition): boolean {
  return (
    type.recurringKeyDateField !== undefined && (type.block === 'task' || type.block === 'event')
  );
}

const isDateKind = ({ kind }: FieldDefinition): boolean => kind === 'date' || kind === 'datetime';

/**
 * Sorts a Type's fields into the form's cards (Figma "New record form"): everything that is not a
 * date goes under The basics, an amount beside its currency and the cycle right after the cost it
 * is the cycle of; the dates go under Dates and reminders. A card with no rows is left out.
 */
export function formGroupsOf(type: TypeDefinition): FormGroups {
  const currencyKeys = new Set((type.moneyFields ?? []).map(({ currencyField }) => currencyField));
  const byKey = new Map(type.fields.map((field) => [field.key, field]));
  const basics: FormRow[] = [];
  for (const field of type.fields) {
    if (isDateKind(field) || currencyKeys.has(field.key)) continue;
    const money = moneyFieldOf(type, field.key);
    const currency = money === undefined ? undefined : byKey.get(money.currencyField);
    basics.push(
      currency === undefined
        ? { kind: 'field', field }
        : { kind: 'money', amount: field, currency },
    );
    if (type.cycleCost?.amountField === field.key) basics.push({ kind: 'cycle' });
  }
  const dates = type.fields.filter(isDateKind);
  // The dates Omniva keeps an eye on come first; the others follow in the Type's order.
  const isKey = ({ key }: FieldDefinition): boolean => type.keyDateFields.includes(key);
  return { basics, dates: [...dates.filter(isKey), ...dates.filter((field) => !isKey(field))] };
}
