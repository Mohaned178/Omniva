import type {
  MoneyAmount,
  OverviewAttention,
  OverviewDecision,
  OverviewKeyDateItem,
} from '@omniva/schemas';

/** A day within this many days is "Soon" (frontend plan §2). */
export const SOON_WITHIN_DAYS = 7;

/** One line of Coming up: a Key date, an overdue Task or a document about to expire. */
export interface ComingUpRow {
  readonly key: string;
  readonly kind: 'keyDate' | 'task' | 'expiring';
  readonly recordId: string;
  readonly recordTitle: string;
  readonly typeKey: string;
  readonly module: OverviewKeyDateItem['module'];
  readonly fieldKey: string;
  readonly date: string;
  /** Whole days from today; negative once it has passed. */
  readonly daysUntil: number;
  readonly precision: 'exact' | 'month';
  readonly amount: MoneyAmount | null;
  readonly remindedVia: OverviewKeyDateItem['remindedVia'];
}

/**
 * Coming up (frontend plan §4): every attention item except the one the decision card asks
 * about, soonest first. A document that is both on the list through a reminder and expiring is
 * one line, the reminder's, since that is the one the user can handle.
 */
export function comingUpRows(
  { upcoming, overdueTasks, expiring }: OverviewAttention,
  decision: OverviewDecision | null,
): readonly ComingUpRow[] {
  const isTheDecision = (item: { recordId: string; fieldKey: string; date: string }): boolean =>
    decision !== null &&
    item.recordId === decision.recordId &&
    item.fieldKey === decision.fieldKey &&
    // A renewal is one occurrence; an ended or expired record is asked about as a whole.
    (decision.kind !== 'renewal' || item.date === decision.date);

  // A Task's due date is a Key date too; once it is overdue the Task has its own line.
  const isOverdueTask = (item: { recordId: string; fieldKey: string }): boolean =>
    overdueTasks.some(
      ({ recordId, fieldKey }) => recordId === item.recordId && fieldKey === item.fieldKey,
    );
  const keyDates = upcoming.filter((item) => !isTheDecision(item) && !isOverdueTask(item));
  const isOnTheList = (item: { recordId: string; fieldKey: string; date: string }): boolean =>
    keyDates.some(
      ({ recordId, fieldKey, date }) =>
        recordId === item.recordId && fieldKey === item.fieldKey && date === item.date,
    );

  return [
    ...keyDates.map((item): ComingUpRow => ({
      ...item,
      key: `key-date-${item.recordId}-${item.fieldKey}-${item.date}`,
      kind: 'keyDate',
    })),
    ...overdueTasks.map((item): ComingUpRow => ({
      ...item,
      key: `task-${item.recordId}-${item.fieldKey}`,
      kind: 'task',
      daysUntil: -item.daysOverdue,
      precision: 'exact',
      amount: null,
      remindedVia: null,
    })),
    ...expiring
      .filter((item) => !isTheDecision(item) && !isOnTheList(item))
      .map((item): ComingUpRow => ({
        ...item,
        key: `expiring-${item.recordId}-${item.fieldKey}`,
        kind: 'expiring',
        precision: 'exact',
        amount: null,
        remindedVia: null,
      })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.recordTitle.localeCompare(b.recordTitle) ||
      a.key.localeCompare(b.key),
  );
}
