import { describe, expect, it } from 'vitest';
import { nextKeyDateOf } from './next-key-date-of.js';

const TODAY = { year: 2026, month: 12, day: 7 } as const;
const MONTHLY = { frequency: 'monthly', interval: 1 } as const;

describe('nextKeyDateOf', () => {
  it('is the soonest Key date still ahead, with the days to it', () => {
    const next = nextKeyDateOf(
      {
        keyDateFields: ['warrantyEndsOn', 'registrationExpires'],
        fields: { warrantyEndsOn: '2027-03-01', registrationExpires: '2026-12-20' },
      },
      TODAY,
    );
    expect(next).toEqual({
      field: 'registrationExpires',
      precision: 'exact',
      day: { year: 2026, month: 12, day: 20 },
      daysUntil: 13,
    });
  });

  it('counts today as ahead', () => {
    const next = nextKeyDateOf(
      { keyDateFields: ['dueOn'], fields: { dueOn: '2026-12-07' } },
      TODAY,
    );
    expect(next?.daysUntil).toBe(0);
  });

  it('moves a repeating date to its next occurrence', () => {
    const next = nextKeyDateOf(
      {
        keyDateFields: ['renewsOn'],
        repeating: { field: 'renewsOn', rule: MONTHLY },
        fields: { renewsOn: '2026-08-09' },
      },
      TODAY,
    );
    expect(next?.day).toEqual({ year: 2026, month: 12, day: 9 });
    expect(next?.daysUntil).toBe(2);
  });

  it('falls back to the latest date that has passed when none is ahead', () => {
    const next = nextKeyDateOf(
      {
        keyDateFields: ['issuedOn', 'expiresOn'],
        fields: { issuedOn: '2020-01-01', expiresOn: '2026-12-01' },
      },
      TODAY,
    );
    expect(next).toMatchObject({ field: 'expiresOn', daysUntil: -6 });
  });

  it('reads a date known only to the month from its first day', () => {
    const next = nextKeyDateOf({ keyDateFields: ['dueOn'], fields: { dueOn: '2027-03' } }, TODAY);
    expect(next).toMatchObject({ precision: 'month', day: { year: 2027, month: 3, day: 1 } });
  });

  it('has none when no date is held or it is marked missing', () => {
    expect(nextKeyDateOf({ keyDateFields: ['dueOn'], fields: {} }, TODAY)).toBeUndefined();
    expect(
      nextKeyDateOf({ keyDateFields: ['dueOn'], fields: { dueOn: 'missing' } }, TODAY),
    ).toBeUndefined();
  });
});
