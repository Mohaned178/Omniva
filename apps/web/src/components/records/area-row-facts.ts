import {
  collectKeyDates,
  nextKeyDateOf,
  parseRecurrenceRule,
  warrantyStatusOf,
  type NextKeyDate,
  type RecurrenceRule,
  type WarrantyStatus,
} from '@omniva/domain-rules';
import {
  moneyFieldOf,
  type CalendarDate,
  type RecordView,
  type TypeDefinition,
} from '@omniva/schemas';

/** The field of an Item's Type that holds the day its warranty ends. */
const WARRANTY_END_FIELD = 'warrantyExpiresOn';

/** What an Area list row says about a record, read from the record and its Type. */
export interface AreaRowFacts {
  readonly record: RecordView;
  /** The date the row leads with; none when the record holds no date. */
  readonly next: NextKeyDate | undefined;
  /** Whether the record's Type has Key dates at all, so a missing one can be said. */
  readonly hasKeyDates: boolean;
  /** An Obligation's Type says where its price is, so a missing price can be said. */
  readonly isPriced: boolean;
  /** What one cycle is expected to cost. */
  readonly price: { readonly minorUnits: number; readonly currency: string } | undefined;
  readonly cycle: RecurrenceRule | undefined;
  /** How long before the shown date its reminder comes; none when there is no reminder. */
  readonly reminderDaysBefore: number | undefined;
  readonly isTask: boolean;
  readonly warranty: WarrantyStatus | undefined;
}

/** Reads a record's row: its next date, price per cycle, cycle, reminder and warranty. */
export function areaRowFactsOf(
  record: RecordView,
  type: TypeDefinition | undefined,
  today: CalendarDate,
): AreaRowFacts {
  const keyDateFields = type?.keyDateFields ?? [];
  const rule = record.recurrence === null ? undefined : parseRecurrenceRule(record.recurrence.rule);
  const repeatingField = type?.recurringKeyDateField;
  const next = nextKeyDateOf(
    {
      keyDateFields,
      fields: record.fields,
      ...(rule !== undefined &&
        repeatingField !== undefined && { repeating: { field: repeatingField, rule } }),
    },
    today,
  );
  const money =
    type?.cycleCost === undefined ? undefined : moneyFieldOf(type, type.cycleCost.amountField);
  const amount = money === undefined ? undefined : record.fields[money.amountField];
  const currency = money === undefined ? undefined : record.fields[money.currencyField];
  return {
    record,
    next,
    hasKeyDates: keyDateFields.length > 0,
    isPriced: money !== undefined,
    price:
      typeof amount === 'number' && typeof currency === 'string'
        ? { minorUnits: amount, currency }
        : undefined,
    cycle: rule,
    reminderDaysBefore: reminderDaysBeforeOf(record, next),
    isTask: type?.block === 'task',
    warranty: warrantyOf(record, type, today),
  };
}

/**
 * Whether the record has run its course (an Item disposed of, an Obligation ended or expired, a
 * Task done), so Omniva sends no reminder for it and its row shows none.
 */
export function hasNoRemindersLeft({ lifecycleState }: RecordView): boolean {
  return (
    lifecycleState === 'disposed' ||
    lifecycleState === 'ended' ||
    lifecycleState === 'expired' ||
    lifecycleState === 'done'
  );
}

function reminderDaysBeforeOf(
  record: RecordView,
  next: NextKeyDate | undefined,
): number | undefined {
  if (next === undefined || hasNoRemindersLeft(record)) return undefined;
  const leads = record.reminderRules
    .filter(({ keyDateField }) => keyDateField === next.field)
    .map(({ daysBefore }) => daysBefore);
  return leads.length === 0 ? undefined : Math.max(...leads);
}

function warrantyOf(
  record: RecordView,
  type: TypeDefinition | undefined,
  today: CalendarDate,
): WarrantyStatus | undefined {
  if (!type?.fields.some(({ key }) => key === WARRANTY_END_FIELD)) return undefined;
  const held = collectKeyDates([WARRANTY_END_FIELD], record.fields)[0];
  if (held === undefined || held.precision === 'missing') return undefined;
  const status = warrantyStatusOf({
    today,
    warrantyEndsOn: { precision: held.precision, day: held.day },
    lifecycleState: record.lifecycleState,
  });
  return status.status === 'not_recorded' ? undefined : status;
}

/**
 * Where a row sits: Me first among people, then the records going on by next date (a date that
 * has passed leads, since it needs a look), then those being cancelled, then the undated.
 */
function groupOf({ record, next }: AreaRowFacts, mePersonId: string | undefined): number {
  if (record.id === mePersonId) return 0;
  if (next === undefined) return 3;
  return record.lifecycleState === 'ending' ? 2 : 1;
}

/** The rows in the order a list shows them (see `groupOf`), by next date and then title within a group. */
export function sortedByNextDate(
  rows: readonly AreaRowFacts[],
  mePersonId: string | undefined,
): readonly AreaRowFacts[] {
  return [...rows].sort(
    (a, b) =>
      groupOf(a, mePersonId) - groupOf(b, mePersonId) ||
      (a.next?.daysUntil ?? 0) - (b.next?.daysUntil ?? 0) ||
      a.record.title.localeCompare(b.record.title),
  );
}

/** Lifecycle states that end or close a record: its date is no longer a renewal to look forward to. */
const CLOSED_STATES: ReadonlySet<string | null> = new Set(['ended', 'disposed', 'done', 'past']);

/** The row for the "next date" summary: the soonest date still ahead of a record that is going on. */
export function nextUpRow(rows: readonly AreaRowFacts[]): AreaRowFacts | undefined {
  return sortedByNextDate(
    rows.filter(
      ({ next, record }) =>
        next !== undefined &&
        next.daysUntil >= 0 &&
        record.lifecycleState !== 'ending' &&
        !CLOSED_STATES.has(record.lifecycleState),
    ),
    undefined,
  )[0];
}
