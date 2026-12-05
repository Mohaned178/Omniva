import { describe, expect, it } from 'vitest';
import { digestDue, type DigestCheck } from './digest-due.js';

const at = (iso: string): Date => new Date(iso);
const LONG_AGO = { year: 2027, month: 1, day: 1 };

/** 2027-03-01 is a Monday. */
function check(overrides: Partial<DigestCheck> & { readonly now: Date }): DigestCheck {
  return { cadence: 'weekly', times: { timeZone: 'UTC' }, createdOn: LONG_AGO, ...overrides };
}

describe('digestDue', () => {
  it('is due on a Monday morning once the send time has come, and not before', () => {
    expect(digestDue(check({ now: at('2027-03-01T07:59:00Z') }))).toBeUndefined();
    expect(digestDue(check({ now: at('2027-03-01T08:00:00Z') }))).toEqual({
      year: 2027,
      month: 3,
      day: 1,
    });
  });

  it('counts the user’s own morning, not the server’s', () => {
    const inTokyo = { timeZone: 'Asia/Tokyo' };

    // 08:00 Monday in Tokyo is 23:00 Sunday UTC.
    expect(digestDue(check({ now: at('2027-02-28T22:59:00Z'), times: inTokyo }))).toBeUndefined();
    expect(digestDue(check({ now: at('2027-02-28T23:00:00Z'), times: inTokyo }))).toEqual({
      year: 2027,
      month: 3,
      day: 1,
    });
  });

  it('holds the digest through quiet hours and sends it when they end', () => {
    const times = { timeZone: 'UTC', quietHours: { startsAt: 6 * 60, endsAt: 9 * 60 } };

    expect(digestDue(check({ now: at('2027-03-01T08:30:00Z'), times }))).toBeUndefined();
    expect(digestDue(check({ now: at('2027-03-01T09:00:00Z'), times }))?.day).toBe(1);
  });

  it('sends a digest quiet hours held all day in the small hours of the day after', () => {
    const heldAllDay = { timeZone: 'UTC', quietHours: { startsAt: 8 * 60, endsAt: 0 } };

    expect(digestDue(check({ now: at('2027-03-01T12:00:00Z'), times: heldAllDay }))).toBe(
      undefined,
    );
    expect(digestDue(check({ now: at('2027-03-02T03:00:00Z'), times: heldAllDay }))?.day).toBe(1);
  });

  it('sends nothing more than two days late', () => {
    expect(digestDue(check({ now: at('2027-03-03T12:00:00Z') }))?.day).toBe(1);
    expect(digestDue(check({ now: at('2027-03-04T12:00:00Z') }))).toBeUndefined();
  });

  it('is not due on the days between', () => {
    expect(digestDue(check({ now: at('2027-03-05T12:00:00Z') }))).toBeUndefined();
  });

  it('sends every other Monday when the cadence is two weeks, always the same ones', () => {
    const fortnightly = (iso: string) => digestDue(check({ now: at(iso), cadence: 'fortnightly' }));
    const dueDays = ['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29']
      .map((day) => fortnightly(`${day}T09:00:00Z`)?.day)
      .filter((day) => day !== undefined);

    expect(dueDays).toHaveLength(2);
    expect((dueDays[1] ?? 0) - (dueDays[0] ?? 0)).toBe(14);
  });

  it('keeps its fortnights across the new year', () => {
    const days = ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'].map(
      (day) =>
        digestDue(
          check({
            now: at(`${day}T09:00:00Z`),
            cadence: 'fortnightly',
            createdOn: { year: 2026, month: 1, day: 1 },
          }),
        ) !== undefined,
    );

    expect(days).toEqual([days[0], !days[0], days[0], !days[0]]);
  });

  it('sends monthly on the first Monday of the month', () => {
    const monthly = (iso: string) => digestDue(check({ now: at(iso), cadence: 'monthly' }));

    expect(monthly('2027-03-01T09:00:00Z')?.day).toBe(1); // the 1st is a Monday
    expect(monthly('2027-03-08T09:00:00Z')).toBeUndefined();
    expect(monthly('2027-04-05T09:00:00Z')).toEqual({ year: 2027, month: 4, day: 5 });
    expect(monthly('2027-04-12T09:00:00Z')).toBeUndefined();
  });

  it('gives a new workspace its first digest on the first digest day after the one it began', () => {
    const createdOn = { year: 2027, month: 3, day: 1 };

    expect(digestDue(check({ now: at('2027-03-01T09:00:00Z'), createdOn }))).toBeUndefined();
    expect(digestDue(check({ now: at('2027-03-08T09:00:00Z'), createdOn }))?.day).toBe(8);
  });
});
