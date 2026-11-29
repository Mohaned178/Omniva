import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import { calendarDateIn } from '../calendar/calendar-date-in.js';
import { dayNumberOf } from '../calendar/day-number.js';
import { occurrenceAt, type Recurrence } from '../recurrence/occurrences.js';
import { RECURRENCE_FREQUENCIES } from '../recurrence/recurrence-rule.js';
import { outcomeOfPassing } from './outcome-of-passing.js';

const date = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });
const exact = (day: CalendarDate) => ({ precision: 'exact', day }) as const;
const MONTHLY_FROM_31_JANUARY: Recurrence = {
  rule: { frequency: 'monthly', interval: 1 },
  startsOn: date(2027, 1, 31),
};

describe('the outcome once a Key date has passed', () => {
  it('rolls an auto-renewing renewal on to its next occurrence the day after it, not on the day', () => {
    const renewal = {
      passing: 'auto_roll',
      keyDate: exact(date(2027, 3, 31)),
      recurrence: MONTHLY_FROM_31_JANUARY,
    } as const;

    expect(outcomeOfPassing({ ...renewal, today: date(2027, 3, 31) })).toBeUndefined();
    expect(outcomeOfPassing({ ...renewal, today: date(2027, 4, 1) })).toEqual({
      passing: 'auto_roll',
      to: date(2027, 4, 30),
    });
  });

  it('rolls past every renewal missed while Omniva was away, to the first still to come', () => {
    expect(
      outcomeOfPassing({
        passing: 'auto_roll',
        keyDate: exact(date(2027, 3, 31)),
        recurrence: MONTHLY_FROM_31_JANUARY,
        today: date(2027, 7, 2),
      }),
    ).toEqual({ passing: 'auto_roll', to: date(2027, 7, 31) });
  });

  it('moves a recurring Event on to its next occurrence in the same way', () => {
    expect(
      outcomeOfPassing({
        passing: 'next_occurrence',
        keyDate: exact(date(2027, 4, 20)),
        recurrence: { rule: { frequency: 'yearly', interval: 1 }, startsOn: date(1960, 4, 20) },
        today: date(2027, 4, 21),
      }),
    ).toEqual({ passing: 'next_occurrence', to: date(2028, 4, 20) });
  });

  it('expires an action-required renewal the day after its date', () => {
    const passport = { passing: 'expiry', keyDate: exact(date(2027, 3, 10)) } as const;

    expect(outcomeOfPassing({ ...passport, today: date(2027, 3, 10) })).toBeUndefined();
    expect(outcomeOfPassing({ ...passport, today: date(2027, 3, 11) })).toEqual({
      passing: 'expiry',
    });
  });

  it('expires a month-only date only once the whole month has passed', () => {
    const marchOnly = {
      passing: 'expiry',
      keyDate: { precision: 'month', day: date(2027, 3, 1) },
    } as const;

    expect(outcomeOfPassing({ ...marchOnly, today: date(2027, 3, 31) })).toBeUndefined();
    expect(outcomeOfPassing({ ...marchOnly, today: date(2027, 4, 1) })).toEqual({
      passing: 'expiry',
    });
  });

  it('never rolls a renewal without the recurrence to roll it by', () => {
    expect(() =>
      outcomeOfPassing({
        passing: 'auto_roll',
        keyDate: exact(date(2027, 3, 31)),
        today: date(2027, 4, 1),
      }),
    ).toThrow(/recurrence/);
  });

  it('rolls at local midnight on the nights the clocks change, in the user’s own time zone', () => {
    const renewalOn = (day: CalendarDate) => ({ passing: 'expiry', keyDate: exact(day) }) as const;
    const inBerlin = (instant: string) => calendarDateIn(new Date(instant), 'Europe/Berlin');

    // Spring: midnight starting 28 March 2027 is still winter time, 23:00 UTC.
    expect(
      outcomeOfPassing({
        ...renewalOn(date(2027, 3, 27)),
        today: inBerlin('2027-03-27T22:59:00Z'),
      }),
    ).toBeUndefined();
    expect(
      outcomeOfPassing({
        ...renewalOn(date(2027, 3, 27)),
        today: inBerlin('2027-03-27T23:00:00Z'),
      }),
    ).toEqual({ passing: 'expiry' });
    // Autumn: midnight starting 31 October 2027 is still summer time, 22:00 UTC.
    expect(
      outcomeOfPassing({
        ...renewalOn(date(2027, 10, 30)),
        today: inBerlin('2027-10-30T21:59:00Z'),
      }),
    ).toBeUndefined();
    expect(
      outcomeOfPassing({
        ...renewalOn(date(2027, 10, 30)),
        today: inBerlin('2027-10-30T22:00:00Z'),
      }),
    ).toEqual({ passing: 'expiry' });
  });

  it('wherever the user moves, never rolls a renewal before its day has ended there, and never past one still to come', () => {
    const ZONES = ['Pacific/Kiritimati', 'Europe/Berlin', 'America/New_York', 'Pacific/Pago_Pago'];
    const daysInMonth = (year: number, month: number): number =>
      new Date(Date.UTC(year, month, 0)).getUTCDate();
    fc.assert(
      fc.property(
        fc.record({
          rule: fc.record({
            frequency: fc.constantFrom(...RECURRENCE_FREQUENCIES),
            interval: fc.integer({ min: 1, max: 3 }),
          }),
          startsOn: fc
            .record({
              month: fc.integer({ min: 1, max: 12 }),
              dayOffset: fc.integer({ min: 0, max: 30 }),
            })
            .map(({ month, dayOffset }) =>
              date(2026, month, 1 + (dayOffset % daysInMonth(2026, month))),
            ),
        }),
        fc.integer({ min: 0, max: 40 }),
        fc.integer({ min: Date.UTC(2027, 0, 1), max: Date.UTC(2029, 0, 1) }),
        fc.constantFrom(...ZONES),
        (recurrence: Recurrence, index, instant, zone) => {
          const renewal = occurrenceAt(recurrence, index);
          const today = calendarDateIn(new Date(instant), zone);
          const outcome = outcomeOfPassing({
            passing: 'auto_roll',
            keyDate: exact(renewal),
            recurrence,
            today,
          });

          if (dayNumberOf(renewal) >= dayNumberOf(today)) {
            expect(outcome).toBeUndefined();
            return;
          }
          let next = index;
          while (dayNumberOf(occurrenceAt(recurrence, next)) < dayNumberOf(today)) next += 1;
          expect(outcome).toEqual({ passing: 'auto_roll', to: occurrenceAt(recurrence, next) });
        },
      ),
    );
  });
});
