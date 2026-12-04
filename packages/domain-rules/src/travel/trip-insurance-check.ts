import { dayNumberOf } from '../calendar/day-number.js';
import { exactDayOf, type TripDates } from './trip-status.js';

/** A policy that covers the Traveller, with the two dates that say when it does. */
export interface CoveringPolicy {
  readonly id: string;
  readonly title: string;
  readonly startedOn: string | undefined;
  readonly renewsOn: string | undefined;
}

/** What the check says; "none found" is a statement about what Omniva holds, not about the world. */
export type TripInsuranceCheck =
  | {
      readonly outcome: 'covered';
      readonly policy: { readonly id: string; readonly title: string };
    }
  | { readonly outcome: 'cannot_tell' }
  | { readonly outcome: 'none_found' };

type PolicyVerdict = 'spans' | 'unknown' | 'does_not_span';

function verdictOf(policy: CoveringPolicy, first: number, last: number): PolicyVerdict {
  const started = exactDayOf(policy.startedOn);
  const renews = exactDayOf(policy.renewsOn);
  if (started === undefined || renews === undefined) return 'unknown';
  if (dayNumberOf(started) > first) return 'does_not_span';
  // Renewing before the trip ends may or may not carry the cover on, which Omniva is not told.
  return dayNumberOf(renews) >= last ? 'spans' : 'unknown';
}

/**
 * Whether a policy that covers the Traveller spans the Trip's dates, from its first day through
 * its last (spec H7 120, GLOSSARY.md, Trip check). No Type marks a policy as
 * travel insurance, so any policy that covers the Traveller counts and is named, so the user can
 * see what the answer rests on; "none found" is said of what Omniva holds (spec H7 120).
 */
export function tripInsuranceCheck({
  trip,
  policies,
}: {
  readonly trip: TripDates;
  readonly policies: readonly CoveringPolicy[];
}): TripInsuranceCheck {
  if (policies.length === 0) return { outcome: 'none_found' };
  const start = exactDayOf(trip.startsOn);
  const end = exactDayOf(trip.endsOn);
  if (start === undefined || end === undefined) return { outcome: 'cannot_tell' };
  const judged = policies.map((policy) => ({
    policy,
    verdict: verdictOf(policy, dayNumberOf(start), dayNumberOf(end)),
  }));
  const spanning = judged.find(({ verdict }) => verdict === 'spans');
  if (spanning !== undefined) {
    return { outcome: 'covered', policy: { id: spanning.policy.id, title: spanning.policy.title } };
  }
  return judged.some(({ verdict }) => verdict === 'unknown')
    ? { outcome: 'cannot_tell' }
    : { outcome: 'none_found' };
}
