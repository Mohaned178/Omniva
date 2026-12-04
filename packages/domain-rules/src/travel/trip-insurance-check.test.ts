import { describe, expect, it } from 'vitest';
import { tripInsuranceCheck } from './trip-insurance-check.js';

const TRIP = { startsOn: '2027-03-10', endsOn: '2027-03-17' };

const policy = (startedOn: string | undefined, renewsOn: string | undefined) => ({
  id: 'policy-1',
  title: 'Travel cover',
  startedOn,
  renewsOn,
});

describe('a policy covering a traveller for the trip dates', () => {
  it('is found when it started by the first day and runs to the last', () => {
    expect(
      tripInsuranceCheck({ trip: TRIP, policies: [policy('2027-01-01', '2028-01-01')] }),
    ).toEqual({
      outcome: 'covered',
      policy: { id: 'policy-1', title: 'Travel cover' },
    });
  });

  it('counts the first and last day of the trip as covered', () => {
    const edges = policy('2027-03-10', '2027-03-17');
    expect(tripInsuranceCheck({ trip: TRIP, policies: [edges] }).outcome).toBe('covered');
  });

  it('is not found when the policy starts after the trip begins', () => {
    const late = policy('2027-03-11', '2028-01-01');
    expect(tripInsuranceCheck({ trip: TRIP, policies: [late] }).outcome).toBe('none_found');
  });

  it('cannot tell when it renews before the trip ends, since the renewal is not known', () => {
    const renewing = policy('2026-03-12', '2027-03-12');
    expect(tripInsuranceCheck({ trip: TRIP, policies: [renewing] }).outcome).toBe('cannot_tell');
  });

  it('cannot tell when the policy has no exact dates, or the trip has none', () => {
    expect(
      tripInsuranceCheck({ trip: TRIP, policies: [policy(undefined, '2028-01-01')] }).outcome,
    ).toBe('cannot_tell');
    expect(
      tripInsuranceCheck({ trip: TRIP, policies: [policy('2027-01', '2028-01-01')] }).outcome,
    ).toBe('cannot_tell');
    expect(
      tripInsuranceCheck({
        trip: { startsOn: '2027-03-10' },
        policies: [policy('2027-01-01', '2028-01-01')],
      }).outcome,
    ).toBe('cannot_tell');
  });

  it('says none was found when no policy covers the traveller', () => {
    expect(tripInsuranceCheck({ trip: TRIP, policies: [] })).toEqual({ outcome: 'none_found' });
  });

  it('prefers a policy that clearly covers over one it cannot judge', () => {
    const outcome = tripInsuranceCheck({
      trip: TRIP,
      policies: [
        policy(undefined, undefined),
        { ...policy('2027-01-01', '2028-01-01'), id: 'policy-2' },
      ],
    });
    expect(outcome).toMatchObject({ outcome: 'covered', policy: { id: 'policy-2' } });
  });
});
