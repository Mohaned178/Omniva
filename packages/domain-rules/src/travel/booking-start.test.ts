import { describe, expect, it } from 'vitest';
import { bookingStartOf, compareBookingStarts, timeZonePlaceOf } from './booking-start.js';

const LONDON_MORNING = '2027-03-14T07:40+00:00[Europe/London]';
const LISBON_EVENING = '2027-03-18T19:05+00:00[Europe/Lisbon]';

describe('when a booking starts', () => {
  it('keeps the time and the zone of a timed booking', () => {
    expect(bookingStartOf(LONDON_MORNING)).toEqual({
      kind: 'timed',
      instant: new Date('2027-03-14T07:40:00Z'),
      timeZone: 'Europe/London',
    });
  });

  it('is a day when the booking has no time, and nothing when it says nothing usable', () => {
    expect(bookingStartOf('2027-03-14')).toEqual({
      kind: 'day',
      day: '2027-03-14',
      firstMoment: Date.UTC(2027, 2, 14),
    });
    expect(bookingStartOf('2027-03')).toEqual({ kind: 'unknown' });
    expect(bookingStartOf('missing')).toEqual({ kind: 'unknown' });
    expect(bookingStartOf(undefined)).toEqual({ kind: 'unknown' });
  });

  it('puts the earliest first whatever its zone, a day-only one by its day, and one with no start last', () => {
    const starts = [
      bookingStartOf(undefined),
      bookingStartOf(LISBON_EVENING),
      bookingStartOf('2027-03-15'),
      bookingStartOf(LONDON_MORNING),
    ];

    const ordered = [...starts].sort(compareBookingStarts);

    expect(ordered).toEqual([starts[3], starts[2], starts[1], starts[0]]);
  });
});

describe('the place a time zone is named for', () => {
  it('is the city of a zone, as the person would say it', () => {
    expect(timeZonePlaceOf('Europe/London')).toBe('London');
    expect(timeZonePlaceOf('America/New_York')).toBe('New York');
    expect(timeZonePlaceOf('America/Argentina/Buenos_Aires')).toBe('Buenos Aires');
  });

  it('is the zone itself when it names no city', () => {
    expect(timeZonePlaceOf('UTC')).toBe('UTC');
  });
});
