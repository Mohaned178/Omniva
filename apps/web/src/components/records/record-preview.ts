import {
  addCalendarDays,
  calendarDateOf,
  keyDateValueOf,
  minorUnitsOfAmountText,
  parseRecurrenceRule,
  type RecurrenceRule,
} from '@omniva/domain-rules';
import {
  isKnownCurrency,
  moneyFieldOf,
  type CalendarDate,
  type TypeDefinition,
} from '@omniva/schemas';

/** What the form holds so far; any part may still be missing while the form is watched. */
export interface PreviewValues {
  readonly title?: string | undefined;
  readonly fields?: Readonly<Record<string, string | undefined>> | undefined;
  readonly reminders?: Readonly<Record<string, string | undefined>> | undefined;
  readonly cycle?: string | undefined;
}

/** What the Preview row and its note say, read from what is typed so far. */
export interface RecordPreviewFacts {
  readonly title: string;
  readonly price: { readonly minorUnits: number; readonly currency: string } | undefined;
  readonly cycle: RecurrenceRule | undefined;
  /** The day the date that matters falls on; none until it is an exact day. */
  readonly day: CalendarDate | undefined;
  /** Days before it the reminder comes; none without a reminder. */
  readonly reminderDaysBefore: number | undefined;
  /** The day the reminder comes, when both are known. */
  readonly reminderDay: CalendarDate | undefined;
  readonly hasKeyDates: boolean;
}

/** The Key date the Preview speaks of: the one that repeats, or else the Type's first. */
export function previewKeyDateField(type: TypeDefinition): string | undefined {
  return type.recurringKeyDateField ?? type.keyDateFields[0];
}

/**
 * Reads the form's raw text leniently: a half-typed amount or currency, or a date not yet
 * complete, simply leaves that part out rather than failing.
 */
export function previewFactsOf(type: TypeDefinition, values: PreviewValues): RecordPreviewFacts {
  const field = previewKeyDateField(type);
  const value = field === undefined ? undefined : keyDateValueOf(values.fields?.[field] ?? '');
  const day = value?.precision === 'exact' ? value.date : undefined;
  const lead = field === undefined ? '' : (values.reminders?.[field] ?? '');
  const reminderDaysBefore = lead === '' ? undefined : Number(lead);
  return {
    title: (values.title ?? '').trim(),
    price: priceOf(type, values),
    cycle: type.cycleCost === undefined ? undefined : parseRecurrenceRule(values.cycle ?? ''),
    day,
    reminderDaysBefore,
    reminderDay:
      day === undefined || reminderDaysBefore === undefined
        ? undefined
        : addCalendarDays(day, -reminderDaysBefore),
    hasKeyDates: type.keyDateFields.length > 0,
  };
}

function priceOf(type: TypeDefinition, values: PreviewValues): RecordPreviewFacts['price'] {
  if (type.cycleCost === undefined) return undefined;
  const money = moneyFieldOf(type, type.cycleCost.amountField);
  if (money === undefined) return undefined;
  const text = (values.fields?.[money.amountField] ?? '').trim();
  const currency = (values.fields?.[money.currencyField] ?? '').trim().toUpperCase();
  if (text === '' || !isKnownCurrency(currency)) return undefined;
  const minorUnits = minorUnitsOfAmountText(text, currency);
  return minorUnits === undefined ? undefined : { minorUnits, currency };
}

/** Today as the form counts it: the UTC day, as the server does until a time zone applies. */
export function todayForPreview(): CalendarDate {
  return calendarDateOf(new Date());
}
