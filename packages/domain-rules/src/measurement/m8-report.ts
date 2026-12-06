import type { ProductEventName, RecordedProductEvent } from './product-event.js';

/** The M8 core criteria's thresholds, set before the beta (product definition, M8). */
const ACTIVATION_THRESHOLD = 0.6;
const ACTIVATION_ITEMS = 10;
const ACTIVATION_DAYS = 7;
const FIRST_SESSION_REMINDER_THRESHOLD = 0.8;
const FIRST_SESSION_MEDIAN_MINUTES = 10;
/** A First session never finished is taken to have ended this long after it started. */
const UNFINISHED_FIRST_SESSION_MINUTES = 60;
const CONNECTION_THRESHOLD = 0.5;
const RETURN_THRESHOLD = 0.4;
/** "Monthly active at 3 months": active in the third calendar month after signing up. */
const RETURN_MONTHS_AFTER = 3;
const SAVES_THRESHOLD = 0.5;
/** Saves are counted over the last 3 calendar months, the current one included. */
const SAVES_MONTHS = 3;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const MONTHS_PER_YEAR = 12;

/** How many of a group meet a criterion, and whether that clears its threshold. */
export interface CriterionResult {
  readonly count: number;
  readonly of: number;
  /** Null while no one is measured yet. */
  readonly share: number | null;
  readonly threshold: number;
  /** Null while no one is measured yet: the criterion neither passes nor fails. */
  readonly passes: boolean | null;
}

export interface M8Report {
  readonly activation: CriterionResult;
  readonly firstSessionReminder: CriterionResult & {
    readonly medianMinutes: number | null;
    readonly medianThresholdMinutes: number;
  };
  readonly connection: CriterionResult;
  readonly monthlyReturn: CriterionResult;
  readonly saves: CriterionResult;
  readonly startingPoints: Readonly<Record<string, number>>;
  readonly capturesByChannel: Readonly<Record<string, number>>;
  readonly identityDocumentUploads: { readonly uploads: number; readonly users: number };
}

/**
 * The M8 success criteria as the Product events recorded so far measure them (product
 * definition, M8): the five core criteria and the signals observed.
 */
export function m8Report(events: readonly RecordedProductEvent[], now: Date): M8Report {
  const byName = eventsByName(events);
  const of = (name: ProductEventName) => byName.get(name) ?? [];
  return {
    activation: activationOf(of, now),
    firstSessionReminder: firstSessionReminderOf(of),
    connection: connectionOf(of),
    monthlyReturn: monthlyReturnOf(of, now),
    saves: savesOf(of, now),
    startingPoints: countByDetail(of('starting-point-chosen')),
    capturesByChannel: countByDetail(of('capture-added')),
    identityDocumentUploads: {
      uploads: of('identity-document-uploaded').length,
      users: new Set(of('identity-document-uploaded').map(({ userId }) => userId)).size,
    },
  };
}

type EventsNamed = (name: ProductEventName) => readonly RecordedProductEvent[];

function activationOf(of: EventsNamed, now: Date): CriterionResult {
  const weekEnds = (signedUp: Date) => signedUp.getTime() + ACTIVATION_DAYS * MS_PER_DAY;
  const cohort = [...firstByUser(of('signed-up'))].filter(
    ([, signedUp]) => weekEnds(signedUp) <= now.getTime(),
  );
  const added = groupByUser(of('record-added'));
  const activated = cohort.filter(
    ([userId, signedUp]) =>
      (added.get(userId) ?? []).filter((at) => at.getTime() < weekEnds(signedUp)).length >=
      ACTIVATION_ITEMS,
  );
  return criterion(activated.length, cohort.length, ACTIVATION_THRESHOLD);
}

function firstSessionReminderOf(of: EventsNamed): M8Report['firstSessionReminder'] {
  const started = new Map([
    ...firstByUser(of('signed-up')),
    ...firstByUser(of('first-session-started')),
  ]);
  const ended = groupByUser(of('first-session-ended'));
  const remindersSet = groupByUser(of('reminder-set'));
  const minutesToReminder = [...started].flatMap(([userId, start]) => {
    const end = endOfFirstSession(start, ended.get(userId) ?? []);
    const first = (remindersSet.get(userId) ?? [])
      .filter((at) => at >= start && at <= end)
      .sort(byTime)[0];
    return first === undefined ? [] : [(first.getTime() - start.getTime()) / MS_PER_MINUTE];
  });
  const result = criterion(
    minutesToReminder.length,
    started.size,
    FIRST_SESSION_REMINDER_THRESHOLD,
  );
  const medianMinutes = median(minutesToReminder);
  return {
    ...result,
    medianMinutes,
    medianThresholdMinutes: FIRST_SESSION_MEDIAN_MINUTES,
    passes:
      result.passes === null
        ? null
        : result.passes && medianMinutes !== null && medianMinutes <= FIRST_SESSION_MEDIAN_MINUTES,
  };
}

function endOfFirstSession(start: Date, endings: readonly Date[]): Date {
  const ending = endings.filter((at) => at >= start).sort(byTime)[0];
  return ending ?? new Date(start.getTime() + UNFINISHED_FIRST_SESSION_MINUTES * MS_PER_MINUTE);
}

function connectionOf(of: EventsNamed): CriterionResult {
  const removed = new Set(of('record-removed').map(({ subjectId }) => subjectId));
  const kept = new Set(
    of('record-added')
      .map(({ subjectId }) => subjectId)
      .filter((id) => !removed.has(id)),
  );
  const links = new Map<string | null, number>();
  const count = (events: readonly RecordedProductEvent[], by: number) => {
    for (const { subjectId, otherId } of events) {
      for (const end of [subjectId, otherId]) links.set(end, (links.get(end) ?? 0) + by);
    }
  };
  count(of('link-added'), 1);
  count(of('link-removed'), -1);
  const linked = [...kept].filter((id) => (links.get(id) ?? 0) > 0);
  return criterion(linked.length, kept.size, CONNECTION_THRESHOLD);
}

function monthlyReturnOf(of: EventsNamed, now: Date): CriterionResult {
  const returnMonthOf = (signedUp: Date) => monthIndexOf(signedUp) + RETURN_MONTHS_AFTER;
  const cohort = [...firstByUser(of('signed-up'))].filter(
    ([, signedUp]) => returnMonthOf(signedUp) < monthIndexOf(now),
  );
  const activeMonths = groupByUser(of('active-in-month'));
  const returned = cohort.filter(([userId, signedUp]) =>
    (activeMonths.get(userId) ?? []).some((at) => monthIndexOf(at) === returnMonthOf(signedUp)),
  );
  return criterion(returned.length, cohort.length, RETURN_THRESHOLD);
}

function savesOf(of: EventsNamed, now: Date): CriterionResult {
  const firstMonth = monthIndexOf(now) - (SAVES_MONTHS - 1);
  const inWindow = ({ occurredAt }: RecordedProductEvent) => monthIndexOf(occurredAt) >= firstMonth;
  const active = new Set(
    of('active-in-month')
      .filter(inWindow)
      .map(({ userId }) => userId),
  );
  const saved = new Set(
    of('save')
      .filter(inWindow)
      .map(({ userId }) => userId),
  );
  const savedAndActive = [...active].filter((userId) => saved.has(userId));
  return criterion(savedAndActive.length, active.size, SAVES_THRESHOLD);
}

function criterion(count: number, of: number, threshold: number): CriterionResult {
  const share = of === 0 ? null : count / of;
  return { count, of, share, threshold, passes: share === null ? null : share >= threshold };
}

function eventsByName(events: readonly RecordedProductEvent[]) {
  const byName = new Map<ProductEventName, RecordedProductEvent[]>();
  for (const event of events) byName.set(event.name, [...(byName.get(event.name) ?? []), event]);
  return byName;
}

/** When each user's events happened, for events by a user. */
function groupByUser(events: readonly RecordedProductEvent[]): Map<string, Date[]> {
  const byUser = new Map<string, Date[]>();
  for (const { userId, occurredAt } of events) {
    if (userId !== null) byUser.set(userId, [...(byUser.get(userId) ?? []), occurredAt]);
  }
  return byUser;
}

/** When each user's first such event happened. */
function firstByUser(events: readonly RecordedProductEvent[]): Map<string, Date> {
  return new Map(
    [...groupByUser(events)].map(([userId, times]) => [userId, [...times].sort(byTime)[0] as Date]),
  );
}

function countByDetail(events: readonly RecordedProductEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { detail } of events) {
    if (detail !== null) counts[detail] = (counts[detail] ?? 0) + 1;
  }
  return counts;
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] as number;
  return sorted.length % 2 === 1 ? upper : ((sorted[middle - 1] as number) + upper) / 2;
}

/** Calendar months counted in UTC, so consecutive months differ by one. */
function monthIndexOf(instant: Date): number {
  return instant.getUTCFullYear() * MONTHS_PER_YEAR + instant.getUTCMonth();
}

function byTime(a: Date, b: Date): number {
  return a.getTime() - b.getTime();
}
