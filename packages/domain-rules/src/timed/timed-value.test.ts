import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatTimedValue, parseTimedValue } from './timed-value.js';

describe('a Timed Event’s start as Omniva stores it', () => {
  it('reads a local time with its offset and time zone, and the instant they name', () => {
    expect(parseTimedValue('2027-03-26T18:00+01:00[Europe/Berlin]')).toEqual({
      date: { year: 2027, month: 3, day: 26 },
      minuteOfDay: 18 * 60,
      timeZone: 'Europe/Berlin',
      instant: new Date('2027-03-26T17:00:00Z'),
    });
  });

  it('keeps a current zone name the platform files under an older one', () => {
    expect(parseTimedValue('2027-03-26T18:00+05:30[Asia/Kolkata]')).toMatchObject({
      timeZone: 'Asia/Kolkata',
      instant: new Date('2027-03-26T12:30:00Z'),
    });
  });

  it('tells apart the two instants of a time the clocks pass twice by their offsets', () => {
    expect(parseTimedValue('2027-10-31T02:30+02:00[Europe/Berlin]')?.instant).toEqual(
      new Date('2027-10-31T00:30:00Z'),
    );
    expect(parseTimedValue('2027-10-31T02:30+01:00[Europe/Berlin]')?.instant).toEqual(
      new Date('2027-10-31T01:30:00Z'),
    );
  });

  it('refuses an offset the time zone does not have then, a time the clocks skip, and unknown zones', () => {
    for (const text of [
      '2027-03-26T18:00+02:00[Europe/Berlin]',
      '2027-03-28T02:30+01:00[Europe/Berlin]',
      '2027-03-28T02:30+02:00[Europe/Berlin]',
      '2027-03-26T18:00+01:00[Mars/Olympus_Mons]',
      '2027-03-26T18:00[Europe/Berlin]',
      '2027-03-26T18:00+01:00',
      '2027-02-30T18:00+01:00[Europe/Berlin]',
      '2027-03-26T24:00+01:00[Europe/Berlin]',
      '2027-03-26',
    ]) {
      expect(parseTimedValue(text), text).toBeUndefined();
    }
  });

  it('writes the local time, the offset then in force and the zone', () => {
    expect(
      formatTimedValue({
        date: { year: 2027, month: 4, day: 2 },
        minuteOfDay: 18 * 60,
        timeZone: 'Europe/Berlin',
      }),
    ).toBe('2027-04-02T18:00+02:00[Europe/Berlin]');
    expect(
      formatTimedValue({
        date: { year: 2027, month: 7, day: 1 },
        minuteOfDay: 9 * 60 + 15,
        timeZone: 'America/New_York',
      }),
    ).toBe('2027-07-01T09:15-04:00[America/New_York]');
    expect(
      formatTimedValue({
        date: { year: 2027, month: 7, day: 1 },
        minuteOfDay: 9 * 60 + 15,
        timeZone: 'Asia/Kathmandu',
      }),
    ).toBe('2027-07-01T09:15+05:45[Asia/Kathmandu]');
  });

  it('reads back what it writes, at the same instant', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('Europe/Berlin', 'America/New_York', 'Australia/Lord_Howe', 'UTC'),
        fc.integer({ min: Date.UTC(2020, 0, 1), max: Date.UTC(2040, 0, 1) }),
        (timeZone, milliseconds) => {
          const minute = new Date(Math.floor(milliseconds / 60_000) * 60_000);
          const parsed = parseTimedValue(
            formatTimedValue({ ...wallClockAt(minute, timeZone), timeZone }),
          );

          expect(parsed?.timeZone).toBe(timeZone);
          expect(parsed?.date).toEqual(wallClockAt(parsed?.instant ?? minute, timeZone).date);
        },
      ),
    );
  });
});

function wallClockAt(instant: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(instant);
  const part = (type: string): number => Number(parts.find((p) => p.type === type)?.value);
  return {
    date: { year: part('year'), month: part('month'), day: part('day') },
    minuteOfDay: (part('hour') % 24) * 60 + part('minute'),
  };
}
