import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import {
  isOccurrenceOf,
  nextOccurrenceOnOrAfter,
  occurrenceAt,
  occurrencesWithin,
  type Recurrence,
} from './occurrences.js';
import { RECURRENCE_FREQUENCIES } from './recurrence-rule.js';

const date = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });
const DAY_MS = 86_400_000;

// Independent oracles: the platform calendar, not the rules' own month tables.
const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();
const serial = ({ year, month, day }: CalendarDate): number =>
  Date.UTC(year, month - 1, day) / DAY_MS;
const fromSerial = (days: number): CalendarDate => {
  const moved = new Date(days * DAY_MS);
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
};

/** The n-th occurrence worked out from first principles, for any frequency. */
function oracleOccurrence({ rule, startsOn }: Recurrence, index: number): CalendarDate {
  const steps = index * rule.interval;
  switch (rule.frequency) {
    case 'daily':
      return fromSerial(serial(startsOn) + steps);
    case 'weekly':
      return fromSerial(serial(startsOn) + 7 * steps);
    case 'monthly':
    case 'yearly': {
      const months = rule.frequency === 'yearly' ? 12 * steps : steps;
      const target = new Date(Date.UTC(startsOn.year, startsOn.month - 1 + months, 1));
      const year = target.getUTCFullYear();
      const month = target.getUTCMonth() + 1;
      return { year, month, day: Math.min(startsOn.day, daysInMonth(year, month)) };
    }
  }
}

const calendarDates = fc
  .record({
    year: fc.integer({ min: 1990, max: 2090 }),
    month: fc.integer({ min: 1, max: 12 }),
    dayOffset: fc.integer({ min: 0, max: 30 }),
  })
  .map(({ year, month, dayOffset }) =>
    date(year, month, 1 + (dayOffset % daysInMonth(year, month))),
  );

const recurrences: fc.Arbitrary<Recurrence> = fc.record({
  rule: fc.record({
    frequency: fc.constantFrom(...RECURRENCE_FREQUENCIES),
    interval: fc.integer({ min: 1, max: 12 }),
  }),
  startsOn: calendarDates,
});

const monthly = (startsOn: CalendarDate, interval = 1): Recurrence => ({
  rule: { frequency: 'monthly', interval },
  startsOn,
});
const yearly = (startsOn: CalendarDate): Recurrence => ({
  rule: { frequency: 'yearly', interval: 1 },
  startsOn,
});

describe('occurrences of a recurrence', () => {
  it('falls on the last day of a shorter month, and back on the 31st after it', () => {
    const renewal = monthly(date(2027, 1, 31));

    expect([0, 1, 2, 3, 4].map((index) => occurrenceAt(renewal, index))).toEqual([
      date(2027, 1, 31),
      date(2027, 2, 28),
      date(2027, 3, 31),
      date(2027, 4, 30),
      date(2027, 5, 31),
    ]);
  });

  it('keeps a 29 February anniversary on 28 February in common years and 29 February in leap years', () => {
    const anniversary = yearly(date(2028, 2, 29));

    expect([0, 1, 2, 3, 4].map((index) => occurrenceAt(anniversary, index))).toEqual([
      date(2028, 2, 29),
      date(2029, 2, 28),
      date(2030, 2, 28),
      date(2031, 2, 28),
      date(2032, 2, 29),
    ]);
  });

  it('steps weekly and daily recurrences by whole days, across months and years', () => {
    expect(
      occurrenceAt({ rule: { frequency: 'weekly', interval: 2 }, startsOn: date(2027, 12, 24) }, 1),
    ).toEqual(date(2028, 1, 7));
    expect(
      occurrenceAt({ rule: { frequency: 'daily', interval: 3 }, startsOn: date(2028, 2, 27) }, 1),
    ).toEqual(date(2028, 3, 1));
  });

  it('lands every occurrence exactly the cycle on from the start, on the start’s day or the month’s last', () => {
    fc.assert(
      fc.property(recurrences, fc.integer({ min: 0, max: 300 }), (recurrence, index) => {
        expect(occurrenceAt(recurrence, index)).toEqual(oracleOccurrence(recurrence, index));
      }),
    );
  });

  it('starts with the day it started until that day has passed', () => {
    const renewal = monthly(date(2027, 3, 15));

    expect(nextOccurrenceOnOrAfter(renewal, date(2020, 1, 1))).toEqual(date(2027, 3, 15));
    expect(nextOccurrenceOnOrAfter(renewal, date(2027, 3, 15))).toEqual(date(2027, 3, 15));
    expect(nextOccurrenceOnOrAfter(renewal, date(2027, 3, 16))).toEqual(date(2027, 4, 15));
  });

  it('finds the first occurrence on or after any day, skipping none', () => {
    fc.assert(
      fc.property(recurrences, calendarDates, (recurrence, day) => {
        const next = nextOccurrenceOnOrAfter(recurrence, day);
        let index = 0;
        while (serial(oracleOccurrence(recurrence, index)) < serial(day)) index += 1;

        expect(next).toEqual(oracleOccurrence(recurrence, index));
      }),
    );
  });

  it('lists the occurrences from the first day of a window up to, not including, its end', () => {
    const renewal = monthly(date(2027, 1, 31), 2);

    expect(
      occurrencesWithin(renewal, { from: date(2027, 3, 31), until: date(2027, 9, 30) }),
    ).toEqual([date(2027, 3, 31), date(2027, 5, 31), date(2027, 7, 31)]);
    expect(
      occurrencesWithin(renewal, { from: date(2026, 1, 1), until: date(2027, 1, 31) }),
    ).toEqual([]);
  });

  it('knows its own days and no others', () => {
    fc.assert(
      fc.property(recurrences, fc.integer({ min: 0, max: 50 }), (recurrence, index) => {
        const occurrence = oracleOccurrence(recurrence, index);
        const next = oracleOccurrence(recurrence, index + 1);

        expect(isOccurrenceOf(recurrence, occurrence)).toBe(true);
        if (serial(next) - serial(occurrence) > 1) {
          expect(isOccurrenceOf(recurrence, fromSerial(serial(occurrence) + 1))).toBe(false);
        }
        expect(isOccurrenceOf(recurrence, fromSerial(serial(recurrence.startsOn) - 1))).toBe(false);
      }),
    );
  });
});
