import type { Overview } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';

/** The summary counts a day: from the decision, the renewals ahead, and Tasks overdue. */
const RENEWALS_WITHIN_DAYS = 14;
/** Nothing "needs you this week" when no date falls inside this many days. */
const THIS_WEEK_DAYS = 7;

const MORNING_FROM_HOUR = 5;
const AFTERNOON_FROM_HOUR = 12;
const EVENING_FROM_HOUR = 18;

type PartOfDay = 'morning' | 'afternoon' | 'evening';

/** Which part of the day an hour (0 to 23) is. The small hours still count as evening's end. */
export function partOfDayAt(hour: number): PartOfDay {
  if (hour >= MORNING_FROM_HOUR && hour < AFTERNOON_FROM_HOUR) return 'morning';
  if (hour >= AFTERNOON_FROM_HOUR && hour < EVENING_FROM_HOUR) return 'afternoon';
  return 'evening';
}

type SummaryKind = 'decisions' | 'renewals' | 'overdue';

interface SummaryPart {
  readonly kind: SummaryKind;
  readonly count: number;
}

/**
 * What the greeting counts, from real data and in the order of its summary: the decision the
 * card asks about (none or one), the renewals and other dates in the next fortnight (the
 * decision's own date is not counted twice), and Tasks overdue. When there is no decision, no
 * date inside the week and no overdue Task, it counts nothing: the week is quiet.
 */
export function summaryPartsOf({ decision, attention }: Overview): readonly SummaryPart[] {
  const isTheDecision = (item: { recordId: string; fieldKey: string }): boolean =>
    decision !== null && item.recordId === decision.recordId && item.fieldKey === decision.fieldKey;
  const ahead = attention.upcoming.filter(
    (item) => item.daysUntil >= 0 && !isTheDecision(item),
  );
  const overdue = attention.overdueTasks.length;
  const hasSomethingThisWeek = ahead.some(({ daysUntil }) => daysUntil <= THIS_WEEK_DAYS);
  if (decision === null && overdue === 0 && !hasSomethingThisWeek) return [];
  return [
    { kind: 'decisions' as const, count: decision === null ? 0 : 1 },
    {
      kind: 'renewals' as const,
      count: ahead.filter(({ daysUntil }) => daysUntil <= RENEWALS_WITHIN_DAYS).length,
    },
    { kind: 'overdue' as const, count: overdue },
  ].filter(({ count }) => count > 0);
}

/**
 * The Overview's greeting: "Good morning." by the hour in the workspace's time zone, then a
 * summary of what needs the user, its first words as the accent ("One decision, two renewals.").
 * `lead` is the accent and `rest` what follows it, ending in a full stop. Until the Overview has
 * loaded there is only the greeting; a quiet week says "Nothing needs you this week."
 */
export function useGreeting(
  overview: Overview | undefined,
  { now, timeZone }: { readonly now: Date; readonly timeZone: string },
): { greeting: string; lead?: string; rest?: string } {
  const t = useTranslations('overview');
  const format = useFormatter();
  const hour = Number(
    format.dateTime(now, { hour: 'numeric', hourCycle: 'h23', timeZone }),
  );
  const greeting = t(`greeting.${partOfDayAt(hour)}`);
  if (overview === undefined) return { greeting };

  const parts = summaryPartsOf(overview);
  const [first, ...others] = parts;
  if (first === undefined) return { greeting, lead: t('summary.quiet'), rest: '' };
  return {
    greeting,
    lead: t(`summary.lead.${first.kind}`, { count: first.count }),
    rest:
      others.map(({ kind, count }) => t('summary.then', { text: t(`summary.rest.${kind}`, { count }) })).join('') +
      t('summary.end'),
  };
}
