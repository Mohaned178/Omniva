import { describe, expect, it } from 'vitest';
import { calendarDateIn } from './calendar-date-in.js';

const at = (iso: string): Date => new Date(iso);

describe('calendarDateIn', () => {
  it('names the next day in a time zone ahead of UTC once its midnight has passed', () => {
    expect(calendarDateIn(at('2027-03-06T15:00:00Z'), 'Asia/Tokyo')).toEqual({
      year: 2027,
      month: 3,
      day: 7,
    });
    expect(calendarDateIn(at('2027-03-06T14:59:59Z'), 'Asia/Tokyo')).toEqual({
      year: 2027,
      month: 3,
      day: 6,
    });
  });

  it('names the day before in a time zone behind UTC until its own midnight', () => {
    expect(calendarDateIn(at('2027-03-07T07:59:59Z'), 'America/Los_Angeles')).toEqual({
      year: 2027,
      month: 3,
      day: 6,
    });
  });

  it('counts the day by local clocks across a daylight-saving change', () => {
    // Berlin moves to summer time at 01:00 UTC on 28 March 2027: midnight is then 22:00 UTC.
    expect(calendarDateIn(at('2027-03-28T22:30:00Z'), 'Europe/Berlin')).toEqual({
      year: 2027,
      month: 3,
      day: 29,
    });
    expect(calendarDateIn(at('2027-03-27T22:30:00Z'), 'Europe/Berlin')).toEqual({
      year: 2027,
      month: 3,
      day: 27,
    });
  });

  it('crosses the year and the date line', () => {
    expect(calendarDateIn(at('2026-12-31T10:00:00Z'), 'Pacific/Kiritimati')).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
    expect(calendarDateIn(at('2027-01-01T10:00:00Z'), 'Pacific/Pago_Pago')).toEqual({
      year: 2026,
      month: 12,
      day: 31,
    });
  });

  it('names the UTC day in UTC', () => {
    expect(calendarDateIn(at('2027-03-01T23:59:59.999Z'), 'UTC')).toEqual({
      year: 2027,
      month: 3,
      day: 1,
    });
  });
});
