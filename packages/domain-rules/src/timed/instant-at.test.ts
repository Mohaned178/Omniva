import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { CalendarDate } from '@omniva/domain-types';
import { localClockOf } from '../calendar/local-clock.js';
import { occurrenceAt } from '../recurrence/occurrences.js';
import { instantAt } from './instant-at.js';

const date = (year: number, month: number, day: number): CalendarDate => ({ year, month, day });
const at = (hours: number, minutes = 0): number => hours * 60 + minutes;
const MINUTE_MS = 60_000;
const QUARTER_HOUR_MS = 15 * MINUTE_MS;
const HOUR_MS = 60 * MINUTE_MS;

const ZONES = [
  'Europe/Berlin',
  'America/New_York',
  'Australia/Sydney',
  'Australia/Lord_Howe',
  'Asia/Kathmandu',
  'Pacific/Chatham',
  'UTC',
];

const daysInMonth = (year: number, month: number): number =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

/** Every instant, on a quarter-hour grid, whose clock in the zone shows that local time. */
function oracleInstantsShowing(local: CalendarDate, minuteOfDay: number, zone: string): number[] {
  const asIfUtc = Date.UTC(local.year, local.month - 1, local.day) + minuteOfDay * MINUTE_MS;
  const found: number[] = [];
  for (
    let instant = asIfUtc - 15 * HOUR_MS;
    instant <= asIfUtc + 15 * HOUR_MS;
    instant += QUARTER_HOUR_MS
  ) {
    const clock = localClockOf(new Date(instant), zone);
    if (
      clock.date.year === local.year &&
      clock.date.month === local.month &&
      clock.date.day === local.day &&
      clock.minuteOfDay === minuteOfDay
    ) {
      found.push(instant);
    }
  }
  return found;
}

describe('the instant a local time falls on in a time zone', () => {
  it('keeps a weekly 18:00 class at 18:00 in Berlin across the spring change, an hour earlier in UTC', () => {
    const classes = {
      rule: { frequency: 'weekly', interval: 1 },
      startsOn: date(2027, 3, 26),
    } as const;

    expect(
      [0, 1].map((index) => instantAt(occurrenceAt(classes, index), at(18), 'Europe/Berlin')),
    ).toEqual([new Date('2027-03-26T17:00:00Z'), new Date('2027-04-02T16:00:00Z')]);
  });

  it('keeps it at 18:00 across the autumn change, an hour later in UTC', () => {
    expect(instantAt(date(2027, 10, 29), at(18), 'Europe/Berlin')).toEqual(
      new Date('2027-10-29T16:00:00Z'),
    );
    expect(instantAt(date(2027, 11, 5), at(18), 'Europe/Berlin')).toEqual(
      new Date('2027-11-05T17:00:00Z'),
    );
  });

  it('moves a time the clocks skip forward by the length of the gap', () => {
    // Berlin goes from 02:00 straight to 03:00 on 28 March 2027.
    expect(instantAt(date(2027, 3, 28), at(2, 30), 'Europe/Berlin')).toEqual(
      new Date('2027-03-28T01:30:00Z'),
    );
  });

  it('takes the first of a time the clocks pass twice', () => {
    // Berlin goes from 03:00 back to 02:00 on 31 October 2027.
    expect(instantAt(date(2027, 10, 31), at(2, 30), 'Europe/Berlin')).toEqual(
      new Date('2027-10-31T00:30:00Z'),
    );
  });

  it('lands on the earliest instant that shows the time, or a little after it when the clocks skip it', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ZONES),
        fc
          .record({
            year: fc.integer({ min: 2020, max: 2040 }),
            month: fc.integer({ min: 1, max: 12 }),
            dayOffset: fc.integer({ min: 0, max: 30 }),
          })
          .map(({ year, month, dayOffset }) =>
            date(year, month, 1 + (dayOffset % daysInMonth(year, month))),
          ),
        fc.integer({ min: 0, max: 95 }).map((quarter) => quarter * 15),
        (zone, local, minuteOfDay) => {
          const instant = instantAt(local, minuteOfDay, zone);
          const showing = oracleInstantsShowing(local, minuteOfDay, zone);
          const [earliest] = showing;

          if (earliest !== undefined) {
            expect(instant.getTime()).toBe(earliest);
          } else {
            const clock = localClockOf(instant, zone);
            expect(clock.date).toEqual(local);
            expect(clock.minuteOfDay).toBeGreaterThan(minuteOfDay);
            expect(clock.minuteOfDay - minuteOfDay).toBeLessThanOrEqual(120);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
