import type { Overview } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useKeyDatePhrase } from '@/components/key-dates/use-key-date-phrase';

/** The summary counts the renewals and other dates inside this many days. */
const DATES_WITHIN_DAYS = 14;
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

type SummaryKind = 'decisions' | 'renewals' | 'dates' | 'overdue';

interface SummaryPart {
  readonly kind: SummaryKind;
  readonly count: number;
}

/**
 * What the greeting counts, from real data, in at most two clauses (Figma: "One decision, two
 * renewals."): the decision the card asks about (none or one), then the renewals in the next
 * fortnight, or, with none, the other dates in it. The decision's own date is not counted twice.
 * A week with no decision and nothing inside it is quiet and counts nothing. An overdue Task is
 * counted only when nothing else is, so that "nothing needs you" is never said over one.
 */
export function summaryPartsOf(
  { decision, attention }: Overview,
  isRenewal: (item: { typeKey: string; fieldKey: string }) => boolean,
): readonly SummaryPart[] {
  const isTheDecision = (item: { recordId: string; fieldKey: string }): boolean =>
    decision !== null && item.recordId === decision.recordId && item.fieldKey === decision.fieldKey;
  const ahead = attention.upcoming.filter((item) => item.daysUntil >= 0 && !isTheDecision(item));
  const overdue = attention.overdueTasks.length;
  const hasSomethingThisWeek = ahead.some(({ daysUntil }) => daysUntil <= THIS_WEEK_DAYS);
  if (decision === null && overdue === 0 && !hasSomethingThisWeek) return [];

  const fortnight = ahead.filter(({ daysUntil }) => daysUntil <= DATES_WITHIN_DAYS);
  const renewals = fortnight.filter(isRenewal).length;
  const others = fortnight.length - renewals;
  const parts: SummaryPart[] = [];
  if (decision !== null) parts.push({ kind: 'decisions', count: 1 });
  if (renewals > 0) parts.push({ kind: 'renewals', count: renewals });
  else if (others > 0) parts.push({ kind: 'dates', count: others });
  if (parts.length === 0 && overdue > 0) parts.push({ kind: 'overdue', count: overdue });
  return parts;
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
  const phrase = useKeyDatePhrase();
  const hour = Number(format.dateTime(now, { hour: 'numeric', hourCycle: 'h23', timeZone }));
  const greeting = t(`greeting.${partOfDayAt(hour)}`);
  if (overview === undefined) return { greeting };

  // A date is a renewal when its field is worded "renews" (the second line's own rule).
  const parts = summaryPartsOf(overview, ({ typeKey, fieldKey }) =>
    phrase(typeKey, fieldKey).startsWith('renews'),
  );
  const [first, ...others] = parts;
  if (first === undefined) return { greeting, lead: t('summary.quiet'), rest: '' };
  return {
    greeting,
    lead: t(`summary.lead.${first.kind}`, { count: first.count }),
    rest:
      others
        .map(({ kind, count }) => t('summary.then', { text: t(`summary.rest.${kind}`, { count }) }))
        .join('') + t('summary.end'),
  };
}
